// SPDX-License-Identifier: GPL-3.0-or-later
// The Palmer House, State and Monroe (John M. Van Osdel, opened 1873-75), as it stood until 1925.
// The State Street front and the corner tower are measured from two photographs, of 1888 and of the
// 1920s, fitted together; the Monroe front follows them where it shows and the opening engraving
// for its order of parts. The cameras and measurements are in
// data/traces/fairgrounds/1893/landmark-views/palmer_house.json.
import { createFacadeKit, finish, tone, frame, along } from './facade-kit-1893.js';
import { lettering } from './fair-signs-1893.js';
import { skin, limb } from './peristyle-figures-1893.js';

/** The flat roof behind the mansards. */
export const PALMER_ROOF=28.7;
// The photographs put the Monroe Street wall this far inside the plot's north line.
const SETBACK=3.4, TOWER={s:8.28,e:4.88,r:4.75};

const stone=finish('#938d81'), field=finish('#8b8579','dressed'), stoneDark=finish('#6b655b','dressed'), pale=finish('#9d968a');
const slate=finish('#6a645c','slate'), lead=finish('#77726a'), sash=finish('#3b2f25'), iron=finish('#3b3c3a','metal');
const wood=finish('#4c3626'), rear=finish('#857763','brick'), chimney=finish('#a0978a','brick'), pot=finish('#c6bdac'), granite=finish('#777167','dressed'), block=finish('#87817a');
const canvas=finish('#f0ebde'), board=finish('#3a3129'), signboard=finish('#d8d0bd'), gilt='#cfae62';
// Floor by floor: sill and head of the four hotel floors under the mansard.
const TIERS=[{base:8.42,cap:14.7,top:15.5,rows:[[8.5,11.15],[12.3,14.6]]},{base:16.5,cap:21.6,top:22.4,rows:[[16.6,18.8],[19.85,21.72]]}];
const PI=Math.PI;

export function drawPalmerHouse(record,foot,{light=false,lift=0}={}){
  const kit=createFacadeKit({light,lift});
  const P=record.pts.map(([e,n])=>[e,-n]);
  const S=frame(P[0],P[1]),E=frame(P[1],P[2]),W=frame(P[3],P[0]);
  const N0=frame(P[2],P[3]), N=frame(along(N0,0,-SETBACK),along(N0,N0.w,-SETBACK));
  const c={kit,foot,light,S,E,N,W};
  const centre=along(W,TOWER.s,-TOWER.e);
  c.centre=centre;
  state(c);monroe(c);tower(c);body(c);
  return kit;
}

// ---- parts -------------------------------------------------------------------------------

/** A column with its base, a little swell to the shaft, and a leafy capital. */
function column({kit,light},p,y0,cap,top,r,m=stone,banded=false){
  if(light){kit.turned(p,[[r,y0],[r,top]],m,{segments:5,cap:false});return;}
  const h=cap-y0;
  const shaft=[],tones=[];
  if(banded){ // blocks and drums by turns on the street floor
    const n=7;
    for(let i=0;i<n;i++){const a=y0+.35+(h-.35)*i/n,z=(h-.35)/n;shaft.push([r,a],[r,a+z*.68],[r*1.2,a+z*.7],[r*1.2,a+z*.97]);tones.push(m,m,block,block);}
  }else shaft.push([r,y0+.36],[r*.99,y0+.3+h*.4],[r*.87,cap-.06]);
  kit.turned(p,[[r*1.42,y0],[r*1.42,y0+.1],[r*1.12,y0+.2],[r*1.22,y0+.28],[r*1.02,y0+.35],...shaft,
    [r*.98,cap-.02],[r*.9,cap+.03]],banded?[m,m,m,m,m,...tones,m,m]:m,{segments:12,cap:false});
  const H=top-cap;
  kit.turned(p,[[r*.9,cap+.03],[r*.98,cap+H*.5],[r*1.18,cap+H*.78],[r*1.5,cap+H*.84],[r*1.5,top]],m,{segments:10,cap:false});
  if(banded)return;
  // Two ranks of leaves curl out from the bell, and a small scroll under each corner of the slab.
  for(const [y,h,n,turn,k] of [[cap+.02,H*.42,8,0,1.3],[cap+H*.28,H*.46,8,.5,1.55]])for(let i=0;i<n;i++){
    const a=(i+turn)*2*PI/n,P=(w,q,v)=>[p[0]+Math.sin(a)*r*q+Math.cos(a)*w,y+v,p[1]+Math.cos(a)*r*q-Math.sin(a)*w],w=r*.34;
    kit.poly([P(-w*.7,1,0),P(w*.7,1,0),P(w,1.08,h*.6),P(-w,1.08,h*.6)],pale);
    kit.poly([P(-w,1.08,h*.6),P(w,1.08,h*.6),P(w*.5,k,h),P(-w*.5,k,h)],pale);
    kit.poly([P(-w*.5,k,h),P(w*.5,k,h),P(0,k*.98,h*.78)].reverse(),stoneDark);
  }
}

/** A path along a wall that steps forward round each pier. */
function stepped(F,a,b,piers,out){
  const pts=[[a,0]];
  for(const [l,r] of piers){
    if(r<=a||l>=b)continue;
    if(l>a+.01)pts.push([l,0],[l,out]);else pts[0]=[a,out];
    if(r<b-.01)pts.push([r,out],[r,0]);else{pts.push([b,out]);return pts.map(([s,d])=>along(F,s,d));}
  }
  pts.push([b,0]);
  return pts.map(([s,d])=>along(F,s,d));
}
/** An entablature or a pedestal course that breaks forward over the piers. */
function course({kit},F,a,b,piers,out,profile,m){
  kit.sweep(stepped(F,a,b,piers,out),profile,m,{caps:true});
  const lo=profile[0][1],hi=profile.at(-1)[1];
  for(const [l,r] of piers){
    const p=Math.max(l,a),q=Math.min(r,b);if(q<=p)continue;
    kit.face(F,[[p,lo,0],[q,lo,0],[q,lo,out],[p,lo,out]],m);
    kit.face(F,[[p,hi,out],[q,hi,out],[q,hi,0],[p,hi,0]],m);
  }
}
const mould=(y,h,out,light,dent=0)=>light?[[0,y],[out,y+h*.75],[0,y+h]]:
  [[0,y],[.05,y+.02],[.05,y+h*.16],[.09,y+h*.18],[.09,y+h*.3],[.04,y+h*.33],[.04,y+h*.55],[.1,y+h*.58],[.12+dent,y+h*.66],[out*.72,y+h*.7],[out*.72,y+h*.8],[out*.85,y+h*.86],[out,y+h*.93],[out,y+h*.97],[0,y+h]];

/** The rounded upper corners of a window opening. */
function corners(kit,F,l,r,t,d,q=.34){
  const k=5,at=i=>[q*(1-Math.sin(PI*i/k/2)),q*(1-Math.cos(PI*i/k/2))];
  for(let i=0;i<k;i++){const [a,b]=at(i),[c,e]=at(i+1);
    // Each corner is a fan from the square angle to the curve.
    kit.face(F,[[l,t,d-.03],[l+c,t-e,d-.03],[l+a,t-b,d-.03]],stoneDark);
    kit.face(F,[[r,t,d-.03],[r-a,t-b,d-.03],[r-c,t-e,d-.03]],stoneDark);}
}

/** A window in its moulded frame, with a sill on little blocks and a cap. */
function framed(c,F,x,w,b,t,d,{lights=2,cap='flat',arch=false,small=false}={}){
  const {kit,light}=c,l=x-w/2,r=x+w/2;
  if(arch){
    const n=lights,p=(w+.16)/n;
    for(let i=0;i<n;i++){const a=l+i*p,z=a+p-.16,R=(z-a)/2;kit.archedWindow(F,a,z,b,t-R,d,{wallFinish:stoneDark,sash,ring:pale,ringWidth:.14,ringOut:.07,depth:.3,blinds:.25});}
    if(light)return;
    kit.box(F,l-.16,r+.16,b-.16,b,d,d+.14,pale);return;
  }
  kit.window(F,l,r,b,t,d,{wallFinish:stoneDark,sash,lights,mullion:.26,depth:.32,blinds:.35});
  if(light)return;
  corners(kit,F,l,r,t,d);
  const e=.2,o=.15;
  kit.box(F,l-e,l,b,t,d,d+o,pale,{foot:false,top:false});kit.box(F,r,r+e,b,t,d,d+o,pale,{foot:false,top:false});
  // The head of each frame rises in a shallow curve with a carved key.
  const k=8,head=i=>t+.2+.09*Math.sin(PI*i/k);
  for(let i=0;i<k;i++){const a=l-e+(r-l+2*e)*i/k,z=l-e+(r-l+2*e)*(i+1)/k;kit.face(F,[[a,t,d+o],[z,t,d+o],[z,head(i+1),d+o],[a,head(i),d+o]],pale);kit.face(F,[[a,head(i),d+o],[z,head(i+1),d+o],[z,head(i+1),d],[a,head(i),d]],pale);}
  kit.face(F,[[l,t,d+o],[l,t,d],[r,t,d],[r,t,d+o]],pale);
  kit.bracket(F,x-.1,x+.1,[[d,t-.02],[d+.18,t+.02],[d+.28,t+.24],[d+.28,t+.36],[d,t+.38]],pale);
  kit.box(F,l-e-.06,r+e+.06,b-.15,b,d,d+.17,pale);
  if(small)return;
  if(cap==='none')return;
  const y=t+.38;
  for(const q of [l-e+.02,r+e-.02])kit.bracket(F,q-.11,q+.11,[[d,y-.85],[d+.1,y-.8],[d+.19,y-.62],[d+.17,y-.42],[d+.36,y-.08],[d+.4,y],[d,y]],pale);
  const P=[along(F,l-e-.1,d),along(F,r+e+.1,d)];
  kit.sweep(P,[[0,y],[.4,y],[.43,y+.05],[.54,y+.14],[.54,y+.2],[0,y+.26]],pale);
  if(cap==='pediment'){ // a raised gabled head with a carved tuft at its middle
    const a=x-w/2-e-.16,z=x+w/2+e+.16,o2=d+.5,y0=y+.24,y1=y+.58;
    kit.face(F,[[a,y0,o2],[z,y0,o2],[x,y1,o2]],pale);
    kit.face(F,[[a,y0,o2],[x,y1,o2],[x,y1,d],[a,y0,d]],pale);kit.face(F,[[x,y1,o2],[z,y0,o2],[z,y0,d],[x,y1,d]],pale);
    kit.turned(along(F,x,d+.46),[[.04,y-.1],[.17,y+.02],[.24,y+.2],[.19,y+.42],[.1,y+.62],[.01,y+.7]],pale,{segments:9});
  }
}

/** The four hotel floors over a run of wall. `bays` are [centre, width, lights, kind];
 *  `columns` single engaged columns; `piers` the ends where a pair stands forward. */
function floors(c,F,a,b,bays,columns,piers){
  const {kit,light}=c,holes=[],OUT=.78;
  for(const tier of TIERS)tier.rows.forEach(([lo,hi],j)=>{for(const [x,w] of bays)holes.push({l:x-w/2,r:x+w/2,b:lo,t:hi,x,w,j});});
  kit.wall(F,a,b,8.4,23.5,0,field,holes);
  TIERS.forEach((tier,k)=>tier.rows.forEach(([lo,hi],j)=>{
    for(const [x,w,n] of bays)framed(c,F,x,w,lo,hi,0,{lights:n,cap:j?'none':k?'flat':'pediment',small:!!j});
  }));
  TIERS.forEach((tier,k)=>{
    for(const s of columns)column(c,along(F,s,.1),tier.base,tier.cap,tier.top,.27);
    for(const [l,r] of piers){
      // Paired columns before a solid pier, on a shared pedestal.
      if(!light){
        for(const s of [l+.42,r-.42])column(c,along(F,s,.38),tier.base+.05,tier.cap,tier.top,.3);
        kit.box(F,l+.04,r-.04,tier.base-(k?.1:.06),tier.base+.05,0,OUT-.04,stone,{foot:false});
      }else kit.box(F,l+.1,r-.1,tier.base-.1,tier.top,0,OUT-.14,stone,{foot:false,top:false});
    }
  });
  course(c,F,a,b,piers,OUT,mould(15.5,.95,.5,light),stone);
  course(c,F,a,b,piers,OUT,mould(22.4,1.1,.75,light),stone);
  if(light)return;
  const gaps=[];let x=a;for(const [l,r] of piers){if(l>x+.3)gaps.push([x,l]);x=Math.max(x,r);}if(b>x+.3)gaps.push([x,b]);
  for(const [l,r] of gaps)kit.dentils(F,l+.1,r-.1,22.93,23.11,.1,.4,.16,.34,stone);
}

/** Slate slope with a dormer two windows high over each bay. */
function mansard(c,F,a,b,bays,{open=[true,true]}={}){
  const {kit,light}=c,y0=23.5,y1=28.45,d0=-.12,d1=-1.75;
  kit.face(F,[[a,y0,d0],[b,y0,d0],[b,y1,d1],[a,y1,d1]],slate);
  for(const [i,s] of [a,b].entries())if(open[i])kit.face(F,i?[[s,y0,d0],[s,y0,-3],[s,y1,-3],[s,y1,d1]]:[[s,y0,-3],[s,y0,d0],[s,y1,d1],[s,y1,-3]],slate);
  kit.face(F,[[a,y0,.3],[b,y0,.3],[b,y0+.01,d0],[a,y0+.01,d0]],lead);
  kit.sweep([along(F,a,d1),along(F,b,d1)],light?[[0,y1-.15],[.25,y1+.1],[0,y1+.25]]:[[-.02,y1-.2],[.12,y1-.14],[.16,y1+.02],[.28,y1+.1],[.28,y1+.2],[.1,y1+.27],[-.6,y1+.27]],lead);
  const slope=y=>d0+(d1-d0)*(y-y0)/(y1-y0);
  for(const [x,w0] of bays){
    if(light){ // one plain dormer for the pair of windows
      const a=x-w0/2,b=x+w0/2;
      kit.face(F,[[a,y0,0],[b,y0,0],[b,28.5,0],[a,28.5,0]],stone);
      kit.face(F,[[a,28.5,0],[b,28.5,0],[b,28.5,-1.9],[a,28.5,-1.9]],lead);
      kit.face(F,[[a,y0,-.3],[a,y0,0],[a,28.5,0],[a,28.5,-1.9]],lead);kit.face(F,[[b,y0,0],[b,y0,-.3],[b,28.5,-1.9],[b,28.5,0]],lead);
      for(const [v,z] of [[23.8,25.7],[26.5,28.25]])kit.pane(F,x-.7,x+.7,v,z,.045,{blinds:-1});
      continue;
    }
    const w=Math.min(1.84,w0),l=x-w/2-.2,r=x+w/2+.2,f=.06,head=28.15,R=(r-l)/2;
    const holes=[{l:x-w/2,r:x+w/2,b:23.8,t:25.7},{l:x-w/2+.27,r:x+w/2-.27,b:26.5,t:28.25}];
    kit.wall(F,l,r,y0,head,f,stone,holes.map(h=>({...h,t:Math.min(h.t,head)})));
    kit.window(F,holes[0].l,holes[0].r,23.8,25.7,f,{wallFinish:stoneDark,sash,lights:2,depth:.2});
    const q=(holes[1].r-holes[1].l)/2;
    // The arched light and its rounded hood.
    const n=12,hood=kit.arch(x,head,R,R*.62,n);
    kit.face(F,[[l,head,f],[r,head,f],...[...hood].reverse().slice(1,-1).map(([s,y])=>[s,y,f])],stone);
    if(light)kit.pane(F,holes[1].l,holes[1].r,26.5,head,f);
    else{
      kit.window(F,holes[1].l,holes[1].r,26.5,head,f,{wallFinish:stoneDark,sash,depth:.2});
      const fan=kit.arch(x,head,q,q*.7,n);
      kit.face(F,[...fan].reverse().map(([s,y])=>[s,y,f+.015]),finish('#8f9694'));
      kit.archRing(F,x,head,q,q*.7,f,pale,{width:R-q,out:.1,steps:n});
      kit.box(F,l-.12,r+.12,25.98,26.2,f-.1,f+.3,pale);
      for(const s of [l+.1,r-.1]){kit.bracket(F,s-.1,s+.1,[[f,25.3],[f+.08,25.36],[f+.14,25.6],[f+.26,25.9],[f+.26,25.98],[f,25.98]],pale);
        kit.bracket(F,s-.09,s+.09,[[f,26.2],[f+.2,26.24],[f+.24,26.5],[f+.1,26.9],[f+.08,27.6],[f+.16,27.9],[f+.16,28.05],[f,28.1]],pale);}
      kit.box(F,x-w/2-.08,x+w/2+.08,23.65,23.8,f,f+.14,pale);
    }
    // Cheeks and the curved roof run back into the slope.
    const back=y=>Math.max(-2.6,y>y1?-2.6:slope(y));
    kit.face(F,[[l,y0,slope(y0)],[l,y0,f],[l,head,f],[l,head,back(head)]],lead);
    kit.face(F,[[r,y0,f],[r,y0,slope(y0)],[r,head,back(head)],[r,head,f]],lead);
    const o=f+.24;
    for(let i=0;i<n;i++){const [s0,v0]=hood[i],[s1,v1]=hood[i+1];
      kit.face(F,[[s0,v0+.06,o],[s1,v1+.06,o],[s1,v1+.06,-2.6],[s0,v0+.06,-2.6]],lead);
      kit.face(F,[[s1,v1,f],[s1,v1+.06,o],[s0,v0+.06,o],[s0,v0,f]],lead);}
  }
}

/** The pavilion's top storey: paired arched lights between long scrolls, and a deep cornice. */
function crownStorey(c,F,a,b,bays,piers,{pediment=null}={}){
  const {kit,light}=c,holes=[];
  for(const [x,w] of bays)holes.push({l:x-w/2,r:x+w/2,b:23.95,t:26.55});
  kit.wall(F,a,b,23.5,28,0,field,holes);
  for(const [x,w,n] of bays){
    const many=Math.max(2,n),p=(w+.2)/many;
    for(let i=0;i<many;i++){const l=x-w/2+i*p,r=l+p-.2,R=(r-l)/2;
      kit.archedWindow(F,l,r,23.95,26.55-R,0,{wallFinish:stoneDark,sash,ring:pale,ringWidth:.16,ringOut:.08,depth:.3});
      if(i<many-1)kit.wall(F,r,r+.2,23.95,26.55,0,stone);}
    if(!light)kit.box(F,x-w/2-.2,x+w/2+.2,23.75,23.95,0,.2,pale);
  }
  for(const [l,r] of piers)for(const s of [l+.45,r-.45])kit.bracket(F,s-.23,s+.23,light?[[0,23.5],[.7,23.6],[.35,25.6],[1,28],[0,28]]:
    [[0,23.52],[.66,23.54],[.8,23.7],[.8,23.95],[.62,24.3],[.4,24.7],[.3,25.2],[.34,25.7],[.55,26.1],[.72,26.45],[.74,26.75],[.62,26.85],[.62,27.25],[.84,27.4],[.96,27.65],[.96,27.95],[0,28]],stone);
  kit.sweep(stepped(F,a,b,[],0),light?[[0,28],[1.1,28.3],[1.25,28.9],[0,29]]:[[0,27.95],[.1,28],[.1,28.2],[.9,28.28],[.95,28.4],[1.1,28.5],[1.25,28.66],[1.3,28.8],[1.3,28.9],[0,29]],stone);
  if(!light)kit.dentils(F,a+.1,b-.1,28.0,28.26,.1,.8,.2,.62,pale);
  if(!light)for(const [x,w] of bays){ // the frieze of upright carved strips over the arches
    const n=Math.max(4,Math.round((w+1)/.46));
    for(let i=0;i<n;i++){const q=x+(i-(n-1)/2)*.46;kit.bracket(F,q-.09,q+.09,[[0,26.86],[.1,26.9],[.14,27.1],[.12,27.5],[.24,27.8],[.24,27.94],[0,27.95]],pale);}
    kit.sweep([along(F,x-w/2-.5,0),along(F,x+w/2+.5,0)],[[0,26.7],[.12,26.72],[.16,26.82],[0,26.86]],pale);
  }
  const back=-6;
  kit.face(F,[[a,29,0],[b,29,0],[b,29,back],[a,29,back]],lead);
  for(const s of [a,b])kit.face(F,s===a?[[a,23.5,back],[a,23.5,0],[a,29,0],[a,29,back]]:[[b,23.5,0],[b,23.5,back],[b,29,back],[b,29,0]],stone);
  kit.face(F,[[b,28,back],[a,28,back],[a,29,back],[b,29,back]],stone);
  if(pediment){
    const [l,r,peak]=pediment,m=(l+r)/2,y=29.0;
    kit.face(F,[[l+.9,y,.05],[r-.9,y,.05],[m,peak-.55,.05]],pale);
    // Raking cornices, and the two slopes of the gable roof behind them.
    for(const s of [-1,1]){
      const A=[m+s*(r-l)/2,y],B=[m,peak],o=1.28,h=.62,len=Math.hypot(B[0]-A[0],B[1]-A[1]),v=[-(B[1]-A[1])/len*h*s*-1,-Math.abs(B[0]-A[0])/len*h];
      const a0=[...A,o],b0=[...B,o],a1=[A[0]+v[0]*-1,A[1]+v[1],o],b1=[B[0],B[1]+v[1]*1.15,o];
      const order=q=>s<0?q:[...q].reverse();
      kit.face(F,order([a1,b1,b0,a0]),stone);
      kit.face(F,order([a0,b0,[B[0],B[1],back],[A[0],A[1],back]]),lead);
      kit.face(F,order([[a1[0],a1[1],.05],[b1[0],b1[1],.05],b1,a1]),stoneDark);
      if(!light)for(let t=.1;t<.97;t+=.055){const x=a1[0]+(b1[0]-a1[0])*t,yy=a1[1]+(b1[1]-a1[1])*t;kit.box(F,x-.11,x+.11,yy-.2,yy+.06,.05,.85,pale,{top:false});}
    }
    kit.face(F,[[r,y,back],[l,y,back],[m,peak,back]],stone);
    if(!light){ // a carved shield and sprays fill the field
      kit.turned(along(F,m,.02),[[.05,29.6],[.5,29.9],[.72,30.5],[.55,31.1],[.05,31.35]],pale,{segments:14});
      for(const s of [-1,1])for(let i=1;i<6;i++)kit.turned(along(F,m+s*(.75+i*.72),.02),[[.04,29.35],[.3-i*.03,29.6],[.24-i*.025,30.3-i*.14],[.02,30.55-i*.17]],pale,{segments:9});
    }
  }
}

/** A stack like a great pedestal with a rounded top, which stands at the corners of the pavilions. */
function stack({kit,light},F,x,d,y,h){
  const w=.85,q=[along(F,x-w,d+w),along(F,x+w,d+w),along(F,x+w,d-w),along(F,x-w,d-w)];
  kit.sweep(q,light?[[0,y],[0,y+h*.7],[.25,y+h*.8],[0,y+h]]:[[.12,y],[.12,y+.35],[0,y+.45],[0,y+h*.62],[.1,y+h*.66],[.34,y+h*.74],[.36,y+h*.82],[.2,y+h*.86],[.1,y+h*.95],[-.25,y+h]],stone,{closed:true});
  kit.poly([...q].map((p,i)=>{const c0=along(F,x,d),k=i<0?1:(w-.25)/w;return [c0[0]+(p[0]-c0[0])*k,y+h,c0[1]+(p[1]-c0[1])*k];}),stoneDark);
}

/** Two tall floors of shops between banded columns, with the balustraded cornice over them. */
function shops(c,F,a,b,piers,posts,{awn=()=>false,skip=[]}={}){
  const {kit,foot,light}=c,OUT=.78,holes=[];
  const stops=[a,...piers.flat(),...posts.flatMap(s=>[s-.2,s+.2]),b].sort((p,q)=>p-q);
  const spans=[];for(let i=0;i<stops.length;i+=2)if(stops[i+1]-stops[i]>.9)spans.push([stops[i],stops[i+1]]);
  const inner=spans.filter(([l,r])=>!skip.some(([p,q])=>l<q-.1&&r>p+.1));
  for(const [l,r] of inner)holes.push({l:l+.14,r:r-.14,b:.5,t:4.15},{l:l+.2,r:r-.2,b:4.95,t:6.9});
  for(const [l,r] of skip)holes.push({l,r,b:foot,t:7.0,through:true});
  kit.wall(F,a,b,foot,8.4,0,granite,holes);
  inner.forEach(([l,r],i)=>{
    const n=Math.max(1,Math.round((r-l)/1.35));
    const entry=n>=3&&i%2===1;
    kit.window(F,l+.14,r-.14,.5,4.15,0,{wallFinish:stoneDark,sash:wood,sill:granite,lights:n,hung:false,transom:3.3,mullion:.12,depth:entry?.5:.3,blinds:0});
    kit.window(F,l+.2,r-.2,4.95,6.9,0,{wallFinish:stoneDark,sash:wood,lights:n,hung:true,mullion:.16,depth:.3,blinds:.3});
    // A sign board tips out over each shop, and a wide awning comes down from under it.
    const lit=i%4===1;
    if(!light){kit.face(F,[[l+.02,4.2,.16],[r-.02,4.2,.16],[r-.02,5.05,.42],[l+.02,5.05,.42]],lit?signboard:board);
      kit.face(F,[[l+.02,5.05,.42],[r-.02,5.05,.42],[r-.02,5.05,0],[l+.02,5.05,0]],board);kit.face(F,[[r-.02,4.2,.16],[l+.02,4.2,.16],[l+.02,4.2,0],[r-.02,4.2,0]],board);
      for(const q of [l+.02,r-.02]){const e=[[q,4.2,0],[q,4.2,.16],[q,5.05,.42],[q,5.05,0]];kit.face(F,q<l+.1?e:e.reverse(),board);}
      for(const [y,d] of [[4.29,.2],[4.9,.387]])kit.face(F,[[l+.12,y,d],[r-.12,y,d],[r-.12,y+.05,d+.015],[l+.12,y+.05,d+.015]],lit?board:finish(gilt));}
    if(awn(i))kit.awning(F,l-.1,r+.1,4.22,1.75,2.5,canvas,.1);
  });
  for(const [l,r] of piers){
    if(light){kit.box(F,l+.1,r-.1,foot,7.3,0,OUT-.14,granite,{foot:false,top:false});continue;}
    kit.box(F,l,r,foot,.75,0,OUT+.06,granite,{foot:false});
    for(const s of [l+.42,r-.42])column(c,along(F,s,.38),.75,6.7,7.3,.33,granite,true);
  }
  if(!light)for(const s of posts)column(c,along(F,s,.02),.3,6.7,7.3,.2,iron);
  course(c,F,a,b,piers,OUT,mould(7.3,1.1,.55,light),stone);
}

// ---- the fronts ---------------------------------------------------------------------------

const four=(a,pitch=4.05)=>Array.from({length:4},(_,i)=>a+pitch*i);

function state(c){
  const {kit,W:F,light}=c,end=F.w;
  const A=four(15.05),B=four(52.95),pav=[[33.75,1.75,2],[40.1,2.9,3],[46.45,1.75,2]];
  const sec=x=>x.map(q=>[q,2.2,2]);
  const piers=[[11.75,13.7],[29.75,32.0],[35.5,37.7],[42.5,44.7],[48.2,50.45],[66.2,68.5],[78,end]];
  const bays=[...sec(A),...pav,...sec(B),[73.25,4.3,3]];
  const mid=x=>x.slice(1).map((q,i)=>(q+x[i])/2);
  const singles=[...mid(A),...mid(B)];
  floors(c,F,11.75,end,bays,singles,piers);
  mansard(c,F,13.7,29.75,sec(A));
  mansard(c,F,50.45,66.2,sec(B));
  shoulder(c,F,11.75,13.7,12.85);link(c,F,11.1,11.75,1);
  crownStorey(c,F,29.75,50.45,pav,piers.slice(1,5),{pediment:[28.7,51.5,33.35]});
  crownStorey(c,F,66.2,end,[[73.25,4.3,3]],piers.slice(5));
  for(const s of [30.9,49.3])stack(c,F,s,-1.6,28.9,3.9);
  for(const s of [67.3,79.1])stack(c,F,s,-1.2,28.9,2.2);
  shops(c,F,11.75,end,piers,[...singles,72.1,74.4],{awn:i=>[0,1,3,8,9,10,12,13].includes(i),skip:[[37.9,42.3]]});
  portico(c,F,37.7,42.5);
}

/** The blind pedestal beside the tower, with a sunk panel and a little curved hood. */
function shoulder({kit,light},F,l,r,x){
  kit.box(F,l,r,23.5,28.3,-2.4,-.1,stone,{foot:false});
  const a=x-.72,b=x+.72,n=light?4:10;
  kit.box(F,a,b,23.5,28.3,-.1,.32,stone,{foot:false,top:false});
  const head=kit.arch(x,28.3,.95,.62,n);
  kit.face(F,[...head].reverse().map(([s,y])=>[s,y,.42]),pale);
  for(let i=0;i<n;i++){const [s0,y0]=head[i],[s1,y1]=head[i+1];kit.face(F,[[s0,y0,.42],[s1,y1,.42],[s1,y1,-2.4],[s0,y0,-2.4]],lead);}
  kit.face(F,[[x-.95,28.3,-.1],[x+.95,28.3,-.1],[x+.95,28.3,.42],[x-.95,28.3,.42]],stoneDark);
  if(light)return;
  kit.box(F,a-.06,b+.06,23.5,24.1,-.1,.42,stone,{foot:false});
  for(const [p,q,y0,y1] of [[a+.1,a+.24,24.5,27.9],[b-.24,b-.1,24.5,27.9],[a+.1,b-.1,24.36,24.5],[a+.1,b-.1,27.9,28.04]])kit.box(F,p,q,y0,y1,.32,.39,pale);
}

/** The dark angle where a front turns in to meet the drum of the tower. */
function link({kit,foot},F,l,r,side){
  const d=-1.7,s=side>0?r:l;
  kit.wall(F,l,r,foot,PALMER_ROOF,d,stoneDark);
  const q=[[s,foot,d],[s,foot,0],[s,23.5,0],[s,23.5,d]];
  kit.face(F,side>0?q:q.reverse(),stoneDark);
}

/** The guests' entrance: coupled banded columns carry an entablature and a curved pediment whose
 *  halves leave room for a group of draped figures. */
function portico(c,F,l,r){
  const {kit,foot,light}=c,out=2.3,m=(l+r)/2;
  kit.box(F,l-.1,r+.1,foot,.12,-2.2,out+.35,granite,{foot:false});
  // The passage in.
  kit.face(F,[[l+.2,foot,0],[l+.2,foot,-2.2],[l+.2,7.0,-2.2],[l+.2,7.0,0]],stoneDark);
  kit.face(F,[[r-.2,foot,-2.2],[r-.2,foot,0],[r-.2,7.0,0],[r-.2,7.0,-2.2]],stoneDark);
  kit.face(F,[[l+.2,7.0,0],[l+.2,7.0,-2.2],[r-.2,7.0,-2.2],[r-.2,7.0,0]],stoneDark);
  kit.sashes(F,l+.2,r-.2,.12,3.1,-2.2,{sash:wood,lights:4,hung:false,bar:.13,blinds:0});
  kit.sashes(F,l+.2,r-.2,3.1,7.0,-2.2,{sash:wood,lights:3,hung:false,bar:.1,transom:5.4,blinds:0});
  const a=l-1.9,b=r+1.9;
  for(const s of [a+.5,l-.45,r+.45,b-.5]){
    kit.box(F,s-.5,s+.5,foot,.95,out-1.1,out+.1,granite,{foot:false});
    column(c,along(F,s,out-.5),.95,6.1,6.75,.36,granite,true);
  }
  const box=[along(F,a,.2),along(F,a,out),along(F,b,out),along(F,b,.2)];
  kit.sweep(box,mould(6.75,1.65,.5,light),stone);
  kit.face(F,[[a,6.75,0],[b,6.75,0],[b,6.75,out],[a,6.75,out]],stoneDark);
  kit.face(F,[[a,8.4,out],[b,8.4,out],[b,8.4,0],[a,8.4,0]],lead);
  // Two low scrolls slope up toward a gap in the middle.
  const n=light?2:6,o=out+.1;
  const line=t=>[a+.1+(m-.75-a-.1)*t,8.42+1.05*Math.sin(t*PI*.5)];
  for(const s of [-1,1]){
    const X=x=>s<0?x:2*m-x,turn=x=>s<0?x:[...x].reverse();
    for(let i=0;i<n;i++){
      const [x0,y0]=line(i/n),[x1,y1]=line((i+1)/n);
      kit.face(F,turn([[X(x0),8.4,o],[X(x1),8.4,o],[X(x1),y1,o],[X(x0),y0,o]]),stone);
      kit.face(F,turn([[X(x0),y0,o],[X(x1),y1,o],[X(x1),y1,.2],[X(x0),y0,.2]]),pale);
    }
    const [x1,y1]=line(1);kit.face(F,turn([[X(x1),8.4,o],[X(x1),8.4,.2],[X(x1),y1,.2],[X(x1),y1,o]]),stoneDark);
  }
  if(light){ // the two seated figures, as plain shapes
    for(const s of [-1,1])kit.turned(along(F,m+s*1.25,1.3),[[.75,9.3],[.5,10.3],[.42,11],[.2,11.25],[.24,11.55],[0,11.75]],pale,{segments:5});
    return;
  }
  // Two draped figures sit on the scrolls with a shield between them.
  statue(kit,F,m-1.25,1.25,9.25,2.35,{turn:-.45,lean:-.06,hands:[[-.42,.86,.22],[.3,.98,.34]]});
  statue(kit,F,m+1.25,1.25,9.25,2.15,{turn:.5,lean:.12,hands:[[-.28,.74,.36],[.5,.66,.16]]});
  kit.turned(along(F,m,out-.35),[[.1,8.4],[.42,8.5],[.55,8.95],[.5,9.5],[.26,9.9],[.32,10.05],[.02,10.2]],pale,{segments:14});
}

/** Put a rounded carving (peristyle-figures-1893.js) into a wall's frame: its x runs along the wall
 *  and its z out of it. */
function carve(kit,F,geo,s,d,y,size,turn,m){
  const p=geo.getAttribute('position'),n=geo.getAttribute('normal'),q=geo.index.array,[x0,z0]=along(F,s,d);
  const c=Math.cos(turn),t=Math.sin(turn),e=[F.u[0]*c-F.n[0]*t,F.u[1]*c-F.n[1]*t],o=[F.n[0]*c+F.u[0]*t,F.n[1]*c+F.u[1]*t];
  const P=i=>{const a=p.getX(i)*size,b=p.getZ(i)*size;return [x0+a*e[0]+b*o[0],y+p.getY(i)*size,z0+a*e[1]+b*o[1]];};
  const N=i=>{const a=n.getX(i),b=n.getZ(i);return [a*e[0]+b*o[0],n.getY(i),a*e[1]+b*o[1]];};
  for(let i=0;i<q.length;i+=3){const k=[q[i],q[i+1],q[i+2]];kit.poly(k.map(P),m,k.map(N));}
  geo.dispose();
}
const mass=(rows,n,options)=>skin(rows.map(([h,a,b,r,d=r])=>[[a,h,b],[r,0,0],[0,0,d]]),n,options);
/** A seated, gowned figure, one unit for a standing height of about 1.7. The photograph gives the
 *  pose and size of the group; the modelling is estimated. */
function statue(kit,F,s,d,y,size,{turn=0,lean=0,hands}){
  const put=(geo,m=pale)=>carve(kit,F,geo,s,d,y,size,turn,m),hip=.5,at=h=>lean*(h-hip);
  put(mass([[.46,0,0,.18,.14],[.63,at(.63),.01,.145,.115],[.82,at(.82),.03,.19,.14],[.95,at(.95),0,.195,.105],[1,at(1),0,.075,.07],[1.06,at(1.06),.015,.058,.062],[1.14,at(1.13),.03,.08,.094],[1.24,at(1.22),.02,.082,.097],[1.3,at(1.26),0,.055,.06]],9,{dome:.6,poles:1}));
  put(mass([[1.12,at(1.12),-.07,.06,.05],[1.23,at(1.22),-.02,.1,.103],[1.32,at(1.27),-.01,.07,.08]],7,{dome:.6,poles:1}),stone);
  put(mass([[0,0,.34,.27,.17],[.26,0,.34,.21,.14],[.47,0,.24,.19,.16],[.6,0,.04,.18,.14]],16,{dome:.1,poles:1,folds:8,depth:.2}));
  for(const k of [-1,1])put(limb([[k*.09,.52,0],[k*.13,.56,.34],[k*.13,.3,.44],[k*.11,0,.4]],[.11,.1,.085,.07],8,{dome:.7,poles:1}));
  put(mass([[-.15,0,-.1,.27,.2],[.46,0,-.08,.21,.17]],9,{dome:.1,poles:1,folds:3,depth:.1}),stone);
  put(limb([[at(.97),.97,.08],[.05,.74,.17],[-.17,.5,.11],[-.25,.12,.06]],[.07,.1,.11,.06],6,{dome:.8,poles:1}));
  hands.forEach(([a,b,z],i)=>{const k=i?1:-1,x=at(.92)+k*.18;put(limb([[x,.92,0],[(x+a)/2+k*.07,(.92+b)/2-.05,z/2],[a,b,z]],[.066,.054,.04],6,{dome:.7,poles:1}));});
}
function bill(kit,G){
  const w=G.w,cloth=finish('#191817');
  kit.face(G,[[0,1.5,0],[w,1.5,0],[w,3.75,0],[0,3.75,0]],cloth);kit.face(G,[[w,1.5,-.02],[0,1.5,-.02],[0,3.75,-.02],[w,3.75,-.02]],cloth);
  const white='#efe9db',ink=finish(white);
  for(const [t,y,h] of [['ALTERATION',3.3,.24],['SALE',2.95,.28],['DISCOUNT',2.02,.27]])letters(kit,G,t,w/2,y,.02,w-.16,h,white);
  letters(kit,G,'25',w/2-.14,2.4,.02,w*.5,.44,white);
  kit.face(G,[[w/2+.14,2.42,.02],[w/2+.19,2.42,.02],[w/2+.37,2.82,.02],[w/2+.32,2.82,.02]],ink);
  for(const [x,y] of [[w/2+.16,2.72],[w/2+.35,2.51]])kit.face(G,Array.from({length:8},(_,i)=>[x+.06*Math.cos(i*PI/4),y+.08*Math.sin(i*PI/4),.02]),ink);
  for(const y of [1.6,1.78,3.62])kit.box(G,.1,w-.1,y,y+.04,0,.01,signboard);
}
/** A half figure that grows out of a bracket hung with garlands: one stands between each pair of
 *  arched windows round the tower, its head level with the sill of the windows above. */
function bearer(kit,G,y){
  const put=(geo,m=pale)=>carve(kit,G,geo,G.w/2,.34,y,1,0,m);
  // The bracket: a narrow foot, a bunch of leaves and fruit, a scrolled neck.
  put(mass([[0,0,-.04,.1,.1],[.22,0,.04,.24,.2],[.5,0,.08,.3,.25],[.78,0,.04,.2,.17],[.98,0,.06,.3,.24],[1.25,0,.1,.38,.3],[1.5,0,.07,.34,.27],[1.66,0,.04,.27,.22]],18,{dome:.2,poles:1,folds:9,depth:.22}));
  // Hips, chest, neck and bearded head, bowed a little over the street.
  put(mass([[1.58,0,.02,.3,.24],[1.8,0,.05,.31,.25],[2.14,0,.1,.41,.31],[2.38,0,.09,.43,.26],[2.52,0,.1,.21,.19],[2.62,0,.15,.16,.17],[2.76,0,.21,.19,.22],[3,0,.21,.22,.24],[3.16,0,.16,.16,.18]],12,{dome:.5,poles:1}));
  put(mass([[2.6,0,.08,.24,.17],[2.9,0,.1,.3,.24],[3.18,0,.12,.26,.24],[3.26,0,.12,.14,.14]],12,{dome:.5,poles:1,folds:6,depth:.12}),stone);
  put(mass([[2.46,0,.32,.06,.07],[2.66,0,.37,.14,.11],[2.82,0,.35,.12,.1]],7,{dome:.6,poles:1,folds:3,depth:.12}),stone);
  for(const k of [-1,1]){
    // The arms come down and fold over the waist; a swag falls from each elbow to the bracket.
    put(limb([[k*.36,2.3,.1],[k*.58,2,.16],[k*.52,1.72,.3],[k*.1,1.78,.42]],[.18,.15,.13,.08],8,{dome:.7,poles:1}));
    put(limb([[k*.6,2.1,.1],[k*.66,1.6,.14],[k*.54,1.1,.16],[k*.3,.75,.2]],[.07,.15,.16,.06],8,{dome:.6,poles:1,folds:4,depth:.22}));
    put(limb([[k*.08,.42,.16],[k*.36,.36,.1],[k*.42,.12,.08],[k*.26,0,.12]],[.08,.1,.09,.05],6,{dome:.7,poles:1}),stone);
  }
}

function monroe(c){
  const {kit,N:F,light}=c,E=e=>F.w-e,flip=q=>q.map(([a,b])=>[E(b),E(a)]).sort((p,r)=>p[0]-r[0]);
  const end=80.6, A=four(12.4,3.95), B=four(59.35,3.95);
  const pav=[[31.6,3.6,3],[41.55,4.2,3],[51.5,3.6,3]];
  const sec=x=>x.map(q=>[E(q),2.15,2]), on=x=>x.map(([q,...k])=>[E(q),...k]);
  const piers=flip([[8.5,10.3],[26.3,28.4],[35.5,37.6],[45.5,47.6],[54.8,56.9],[73.2,75.2],[78.7,end]]);
  const last=[[76.95,1.9,2]],mid=x=>x.slice(1).map((q,i)=>E((q+x[i])/2));
  const singles=[...mid(A),...mid(B)];
  floors(c,F,E(end),E(8.35),[...sec(A),...on(pav),...sec(B),...on(last)],singles,piers);
  mansard(c,F,E(26.3),E(10.3),sec(A));mansard(c,F,E(73.2),E(56.9),sec(B));
  shoulder(c,F,E(10.3),E(8.35),E(9.45));link(c,F,E(8.35),E(7.7),-1);
  crownStorey(c,F,E(56.9),E(26.3),on(pav),piers.slice(2,6),{pediment:[E(57.4),E(25.8),33]});
  crownStorey(c,F,E(end),E(73.2),on(last),piers.slice(0,2));
  for(const e of [27.4,55.8])stack(c,F,E(e),-1.6,28.9,3.1);
  shops(c,F,E(end),E(8.35),piers,[...singles,E(33.0),E(30.2),E(50.1),E(52.9)],{awn:i=>i%3===1,skip:[[E(43.6),E(39.5)]]});
  canopy(c,F,E(43.9),E(39.2));
  // The plainer wing that goes on toward Wabash.
  const wing=[];const n=3,p=E(end)/n;
  for(let i=0;i<n;i++)for(const [b,t] of [[4.95,6.8],[9.1,11.2],[12.8,14.7],[16.2,18],[19.5,21.2]])wing.push({l:(i+.5)*p-.95,r:(i+.5)*p+.95,b,t});
  const shop=Array.from({length:n},(_,i)=>({l:i*p+.3,r:(i+1)*p-.3,b:.5,t:4.1}));
  kit.wall(F,0,E(end),c.foot,22.9,0,stone,[...wing,...shop]);
  for(const h of wing)framed(c,F,(h.l+h.r)/2,h.r-h.l,h.b,h.t,0,{cap:'none',small:true});
  for(const h of shop)kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:stoneDark,sash:wood,lights:2,hung:false,transom:3.3,depth:.3,blinds:0});
  kit.sweep([along(F,0),along(F,E(end))],mould(22.6,1.2,.7,light),stone);
  kit.sweep([along(F,0),along(F,E(end))],mould(7.3,1.1,.4,light),stone);
}

/** The iron and glass canopy at the ladies' entrance on Monroe Street, with its two lamps. */
function canopy(c,F,l,r){
  const {kit,foot,light}=c,out=3.1,y=4.9;
  kit.face(F,[[l+.3,foot,0],[l+.3,foot,-1.4],[l+.3,7.0,-1.4],[l+.3,7.0,0]],stoneDark);
  kit.face(F,[[r-.3,foot,-1.4],[r-.3,foot,0],[r-.3,7.0,0],[r-.3,7.0,-1.4]],stoneDark);
  kit.face(F,[[l+.3,7.0,0],[l+.3,7.0,-1.4],[r-.3,7.0,-1.4],[r-.3,7.0,0]],stoneDark);
  kit.sashes(F,l+.3,r-.3,.08,7.0,-1.4,{sash:wood,lights:4,hung:false,transom:3.2,bar:.11,blinds:0});
  const plan=[along(F,l,.05),along(F,l,out),along(F,r,out),along(F,r,.05)];
  kit.sweep(plan,light?[[0,y],[.1,y+.3],[0,y+.62]]:[[-.03,y],[.02,y],[.02,y+.08],[-.02,y+.1],[-.02,y+.5],[.08,y+.56],[.1,y+.62],[0,y+.68]],iron);
  const glass=finish('#b0b7ae'),top=y+1.75,a=[l+1.15,r-1.15];
  // A hipped glass roof, seen from above and from the walk beneath.
  const q=[[[l,y+.66,out],[r,y+.66,out],[a[1],top,1],[a[0],top,1]],[[l,y+.66,.05],[l,y+.66,out],[a[0],top,1],[a[0],top,.05]],[[r,y+.66,out],[r,y+.66,.05],[a[1],top,.05],[a[1],top,1]],[[a[0],top,1],[a[1],top,1],[a[1],top,.05],[a[0],top,.05]]];
  for(const f of q){kit.face(F,f,glass);kit.face(F,[...f].reverse().map(([s,v,d])=>[s,v-.03,d]),tone(glass,.75));}
  for(const s of [l+.25,r-.25]){
    const p=along(F,s,out-.1);
    kit.turned(p,light?[[.1,foot],[.06,3],[.06,y]]:[[.24,foot],[.24,.25],[.18,.3],[.16,.7],[.1,.8],[.07,1],[.065,3.1],[.11,3.16],[.11,3.24],[.05,3.3],[.07,y-.3],[.16,y-.1],[.16,y]],iron,{segments:12});
    if(!light)kit.turned(along(F,s,out+.32),[[.06,3.05],[.1,3.12],[.24,3.5],[.3,3.62],[.17,3.82],[.1,3.86],[.08,3.96],[.02,4.02]],finish('#c9c5b2'),{segments:10});
  }
  if(light)return;
  for(let i=1;i<10;i++){const s=l+(r-l)*i/10,t=a[0]+(a[1]-a[0])*i/10;kit.face(F,[[s-.025,y+.69,out],[s+.025,y+.69,out],[t+.025,top+.03,1],[t-.025,top+.03,1]],iron);}
  const scallops=Math.round((r-l)/.3);
  for(let i=0;i<scallops;i++){const s=l+(r-l)*(i+.5)/scallops;kit.face(F,[[s-.14,y,out-.02],[s-.07,y-.13,out-.02],[s+.07,y-.13,out-.02],[s+.14,y,out-.02]],iron);}
  const G=frame(along(F,l,out),along(F,r,out));
  letters(kit,G,'PALMER HOUSE',(r-l)/2,y+.16,.012,r-l-.9,.28);
  const H=frame(along(F,r,out),along(F,r,.05));
  letters(kit,H,'LADIES ENTRANCE',H.w/2,y+.16,.012,H.w-.5,.24);
}

/** Raised letters, in the same strokes the district's other signs use. */
export function letters(kit,F,text,x,y,d,width,height,color=gilt){
  lettering((tint,...q)=>{
    const pts=q.filter(Boolean).map(([s,v,z])=>[s,v,-z]);
    kit.face(F,pts,finish(tint));
  },text,x,y,-d,width,height,color,'roman');
}

function balustrade({kit,light},path,y,d=0){
  if(light)return;
  kit.sweep(path,[[d-.08,y],[d+.08,y],[d+.08,y+.08],[d-.08,y+.08]],stone);
  kit.sweep(path,[[d-.1,y+.56],[d+.1,y+.56],[d+.12,y+.64],[d+.1,y+.72],[d-.1,y+.72]],stone);
  for(let i=0;i<path.length-1;i++){
    const G=frame(path[i],path[i+1]),n=Math.max(1,Math.round(G.w/.3));
    for(let j=0;j<n;j++)kit.turned(along(G,(j+.5)*G.w/n,d),[[.05,y+.08],[.085,y+.22],[.04,y+.42],[.06,y+.56]],stone,{segments:6,cap:false});
  }
}

// ---- the corner tower -----------------------------------------------------------------------

function tower(c){
  const {kit,centre:[cx,cz],W,N,light,foot}=c,R=TOWER.r;
  const west=Math.atan2(W.n[0],W.n[1]),north=Math.atan2(N.n[0],N.n[1]);
  let quarter=north-west;while(quarter>PI)quarter-=2*PI;while(quarter<-PI)quarter+=2*PI;
  // Angles are measured round from due west toward north: u=0 faces State, u=1 faces Monroe.
  const ang=u=>west+quarter*u, at=(u,r)=>{const t=ang(u);return [cx+r*Math.sin(t),cz+r*Math.cos(t)];};
  // Right-handed as seen from outside: State is to the right of Monroe.
  const arc=(r,u0=1.72,u1=-.72,n=light?14:44)=>Array.from({length:n+1},(_,i)=>at(u0+(u1-u0)*i/n,r));
  const posts=[1.25,.75,.25,-.25], bays=[1.5,1,.5,0,-.5];
  const ring=(profile,m,o={})=>kit.sweep(arc(R),profile,m,{curved:true,caps:false,...o});
  // Street floors: shop windows curve between banded columns.
  const panel=(u,draw)=>{
    // Each bay: a narrow strip of wall, two lights, and a strip, turning with the drum.
    const cut=[-1,-.62,0,.62,1].map(k=>u-k*.25);
    for(let i=0;i<4;i++){const G=frame(at(cut[i],R),at(cut[i+1],R));draw(G,i,(i===1||i===2)&&u>=0&&u<=1);}
  };
  for(const u of bays){
    panel(u,(G,i,open)=>{
      const shop=[{b:.5,t:4.15},{b:4.95,t:6.9}].map(h=>({l:open?.08:.25,r:G.w-(open?.08:.25),...h}));
      const use=open?shop:[];
      kit.wall(G,0,G.w,foot,8.4,0,granite,use);
      for(const h of use)kit.window(G,h.l,h.r,h.b,h.t,0,{wallFinish:stoneDark,sash:wood,depth:.25,hung:h.b>1,transom:h.b<1?3.3:0,blinds:h.b<1?0:.3});
      const rows=[[8.5,10.95],[12.5,14.5],[16.75,18.85],[20.1,22.05]].map(([b,t])=>({l:i===1?.27:.09,r:G.w-(i===1?.09:.27),b,t}));
      const arched={l:.14,r:G.w-.14,b:24.3,t:26.55},upper={l:.16,r:G.w-.16,b:27.35,t:29.05};
      const holes=open?[...rows,arched,upper]:[];
      kit.wall(G,0,G.w,8.4,29.5,0,field,holes);
      if(!open)return;
      for(const h of rows){kit.window(G,h.l,h.r,h.b,h.t,0,{wallFinish:stoneDark,sash,depth:.3,blinds:.3});if(!light)corners(kit,G,h.l,h.r,h.t,0,.3);}
      kit.archedWindow(G,arched.l,arched.r,arched.b,arched.t-(arched.r-arched.l)/2,0,{wallFinish:stoneDark,sash,ring:pale,ringWidth:.13,ringOut:.07,depth:.3,blinds:.3});
      kit.window(G,upper.l,upper.r,upper.b,upper.t,0,{wallFinish:stoneDark,sash,depth:.28,blinds:.3});
    });
    if(light||u<0||u>1)continue;
    // Moulded frames bend round each pair of lights.
    const part=(r,k=.74)=>Array.from({length:7},(_,i)=>at(u+(1-2*i/6)*k*.25,r));
    for(const [b,t,cap] of [[8.5,10.95,1],[12.5,14.5,0],[16.75,18.85,1],[20.1,22.05,0]]){
      kit.sweep(part(R),[[0,t+.02],[.13,t+.04],[.15,t+.12],[.09,t+.16],[.09,t+.26],[.15,t+.3],[.15,t+.36],[0,t+.38]],pale,{curved:true});
      // Jambs with small ears at the head, a strip between the lights and a carved key.
      for(const k of [-1,1]){
        const J=(p,q)=>k<0?frame(at(u+q*.25,R),at(u+p*.25,R)):frame(at(u-p*.25,R),at(u-q*.25,R));
        const A=J(.615,.72);kit.box(A,0,A.w,b,t+.03,0,.12,pale,{foot:false,top:false});
        const B=J(.72,.82);kit.box(B,0,B.w,t-.45,t+.38,0,.12,pale);
      }
      const K=frame(at(u+.03,R),at(u-.03,R));
      kit.box(K,K.w/2-.09,K.w/2+.09,b,t,0,.07,pale,{foot:false,top:false});
      kit.bracket(K,0,K.w,[[.1,t-.1],[.24,t],[.32,t+.3],[.3,t+.46],[.1,t+.5]],pale);
      kit.sweep(part(R),[[0,b-.2],[.06,b-.18],[.16,b-.1],[.16,b-.02],[0,b]],pale,{curved:true});
      if(cap&&t>12)kit.sweep(part(R,.84),[[0,t+.5],[.14,t+.52],[.4,t+.64],[.46,t+.74],[.46,t+.82],[0,t+.88]],pale,{curved:true});
    }
    // A moulded panel encloses the pair of arched lights, with a curved head under the top windows.
    for(const k of [-1,1]){const p=.66*.25*k,q=.78*.25*k,A=k<0?frame(at(u+p,R),at(u+q,R)):frame(at(u+q,R),at(u+p,R));kit.box(A,0,A.w,24.1,26.75,0,.12,pale,{foot:false,top:false});}
    kit.sweep(part(R,.78),[[0,26.72],[.14,26.74],[.14,26.9],[.08,26.94],[.08,27.02],[.2,27.1],[.22,27.2],[0,27.26]],pale,{curved:true});
    kit.sweep(part(R,.78),[[0,23.98],[.16,24],[.16,24.12],[0,24.18]],pale,{curved:true});
    {const K=frame(at(u+.035,R),at(u-.035,R));kit.bracket(K,0,K.w,[[0,26.3],[.2,26.4],[.3,26.8],[.34,27.3],[0,27.42]],pale);}
    // A stone balcony on consoles at the third floor, and a low one at the floor above the shops.
    kit.sweep(part(R,.8),[[0,11.55],[.1,11.57],[.3,11.71],[.52,11.75],[.52,11.85],[0,11.87]],pale,{curved:true});
    kit.sweep(part(R+.44,.79),[[0,11.85],[0,12.37],[.05,12.39],[.05,12.47],[-.1,12.47],[-.1,11.85]],pale,{curved:true});
    for(const q of [.72,0,-.72]){const G=frame(at(u+q*.25+.03,R),at(u+q*.25-.03,R));kit.bracket(G,0,G.w,[[0,11.24],[.1,11.27],[.16,11.36],[.44,11.5],[.46,11.56],[0,11.56]],pale);}
  }
  for(const u of posts){
    column(c,at(u,R+.3),.75,6.65,7.25,.36,granite,true);
    column(c,at(u,R+.28),8.5,14.66,15.46,.31);column(c,at(u,R+.28),16.55,21.94,22.74,.31);
    if(light)continue;
    const k=.085;
    for(const [b,t,m] of [[foot,.75,granite],[8.3,8.55,stone],[16.2,16.6,stone]])kit.sweep([at(u+k,R),at(u+k,R+.72),at(u-k,R+.72),at(u-k,R)],[[0,b],[0,t]],m);
    kit.poly([at(u+k,R),at(u+k,R+.72),at(u-k,R+.72),at(u-k,R)].map(p=>[p[0],.75,p[1]]),granite);
    // Carved half figures between the arched windows carry the cornice.
    const G=frame(at(u+.07,R),at(u-.07,R));
    bearer(kit,G,24.15);
    kit.bracket(G,0,G.w,[[0,27.5],[.52,27.52],[.56,27.64],[.4,27.72],[.3,27.95],[.3,28.35],[.44,28.75],[.66,28.9],[.8,29.12],[.9,29.45],[0,29.5]],stone);
    for(const s of [.12,G.w-.12])kit.bracket(G,s-.1,s+.1,[[.3,28],[.44,28.02],[.5,28.16],[.4,28.34],[.5,28.56],[.6,28.72],[.3,28.74]],pale);
  }
  // Dark inside the drum, behind the glass.
  kit.turned([cx,cz],[[R-.5,foot],[R-.5,29.5]],finish('#191817'),{segments:light?10:24,cap:false});
  // Four sale bills of black cloth hang along the corner in the photograph of 1888: two on the
  // tower and two on Monroe Street.
  if(!light)for(const G of [.36,.14].map(u=>frame(at(u+.07,R+.74),at(u-.07,R+.74))).concat([9.4,12.15].map(e=>frame(along(N,N.w-e-.55,.96),along(N,N.w-e+.55,.96)))))bill(kit,G);
  // The round entablatures, deep enough to stand over the columns.
  const over=(y,h,out)=>light?[[0,y],[.62,y],[.62,y+h*.6],[out,y+h*.8],[out,y+h*.95],[0,y+h]]:
    [[0,y],[.62,y],[.62,y+h*.16],[.66,y+h*.18],[.66,y+h*.32],[.61,y+h*.35],[.61,y+h*.56],[.7,y+h*.6],[.74,y+h*.68],[out-.12,y+h*.74],[out-.1,y+h*.84],[out,y+h*.92],[out,y+h*.97],[0,y+h]];
  ring(over(7.25,1.05,1.05),stone);ring(over(15.46,.78,1.05),stone);ring(over(22.74,1.25,1.3),stone);
  ring(light?[[0,29.1],[1.1,29.6],[1.4,30.1],[1.4,30.4],[-.3,30.6]]:[[0,29.1],[.1,29.14],[.12,29.4],[.3,29.46],[.95,29.62],[1,29.8],[1.05,29.92],[1.18,30.12],[1.22,30.28],[1.22,30.4],[1.05,30.48],[-.3,30.66]],stone);
  if(!light){
    balustrade(c,arc(R+.72,1.62,-.62,40),8.28);
    balustrade(c,arc(R+.72,1.62,-.62,40),16.22);
    for(let i=0;i<46;i++){ // dentils under the round cornices
      const u=1.62-2.24*i/45;
      for(const [b,t,d0,d1] of [[23.45,23.62,.7,1],[29.4,29.58,.12,.66]]){const G=frame(at(u+.011,R),at(u-.011,R));kit.box(G,0,G.w,b,t,d0,d1,pale,{top:false});}
    }
  }
  dome(c,at);
}

function dome(c,at){
  const {kit,light,centre}=c;
  // A tall curb, then the swelling slate dome with its eight ribs.
  const rows=[[4.55,30.6],[4.55,31.0],[4.5,31.5],[4.42,32.2],[4.25,33],[3.98,33.8],[3.6,34.6],[3.1,35.3],[2.5,35.9],[1.8,36.35],[1.35,36.55]];
  kit.turned(centre,light?rows.filter((_,i)=>i%2===0):rows,slate,{segments:light?16:48,cap:false});
  const top=[[1.35,36.5],[1.5,36.6],[1.5,36.75],[1.15,36.9],[1.02,37.5],[1.1,37.62],[1.5,37.78],[1.72,38.05],[1.74,38.3],[1.55,38.6],[1.1,38.85],[.5,38.98],[.2,39.15],[.12,39.5],[.06,39.7]];
  kit.turned(centre,light?top.filter((_,i)=>i%3===0):top,lead,{segments:light?8:28});
  kit.turned(centre,[[.055,39.6],[.04,45.5],[.1,45.55],[.1,45.7],[.01,45.8]],iron,{segments:6});
  const angles=[1.25,.75,.25,-.25,1.75,2.25,2.75,3.25];
  for(const u of angles){
    if(light)continue;
    // Ribs, rolled at the foot, with a ball on the cornice before each.
    for(let i=1;i<rows.length-1;i++){
      const [r0,y0]=rows[i],[r1,y1]=rows[i+1],k=q=>.17/q*(2/PI);
      const a=at(u+k(r0),r0+.02),b=at(u-k(r0),r0+.02),d=at(u-k(r1),r1+.02),e=at(u+k(r1),r1+.02);
      const A=at(u+k(r0)*.7,r0+.17),B=at(u-k(r0)*.7,r0+.17),D=at(u-k(r1)*.7,r1+.17),H=at(u+k(r1)*.7,r1+.17);
      const P=(p,y)=>[p[0],y,p[1]];
      kit.poly([P(A,y0),P(B,y0),P(D,y1),P(H,y1)],lead);kit.poly([P(a,y0),P(A,y0),P(H,y1),P(e,y1)],lead);kit.poly([P(B,y0),P(b,y0),P(d,y1),P(D,y1)],lead);
    }
    kit.turned(at(u,5.1),[[.3,30.5],[.24,30.62],[.16,30.72],[.3,30.82],[.5,31.1],[.55,31.35],[.5,31.6],[.3,31.86],[.05,31.96]],pale,{segments:16});
  }
  for(const u of [1.5,1,.5,0,-.5,2,2.5,3]){
    // A dormer with a round light over a square one.
    const hw=.82,r=4.74,t=hw/r*(2/PI),G=frame(at(u+t,r),at(u-t,r)),w=G.w,m=w/2;
    const sq={l:m-.45,r:m+.45,b:31.3,t:32.75};
    kit.wall(G,0,w,30.55,33.7,0,stone,light?[]:[sq]);
    if(light)kit.rect(G,sq.l,sq.r,sq.b,sq.t,.02,finish('#4a5356'));
    else kit.window(G,sq.l,sq.r,sq.b,sq.t,0,{wallFinish:stoneDark,sash,depth:.25});
    const n=light?6:16,head=kit.arch(m,33.7,w/2,w*.55,n),back=-2.6;
    kit.face(G,[[0,33.7,0],[w,33.7,0],...[...head].reverse().slice(1,-1).map(([s,y])=>[s,y,0])],stone);
    for(let i=0;i<n;i++){const [s0,y0]=head[i],[s1,y1]=head[i+1];kit.face(G,[[s0,y0+.08,.2],[s1,y1+.08,.2],[s1,y1+.08,back],[s0,y0+.08,back]],lead);}
    kit.face(G,[[0,30.55,-1.6],[0,30.55,0],[0,33.7,0],[0,33.7,-1.6]],stone);kit.face(G,[[w,30.55,0],[w,30.55,-1.6],[w,33.7,-1.6],[w,33.7,0]],stone);
    if(light)continue;
    kit.archRing(G,m,33.7,w/2-.2,w*.55-.2,0,stone,{width:.28,out:.2,steps:n});
    // The round light: a dark pane in a rolled frame.
    const disc=(q,z)=>Array.from({length:20},(_,i)=>[m+q*Math.cos(i*PI/10),33.72+q*Math.sin(i*PI/10),z]);
    kit.face(G,disc(.4,.05),finish('#3c4548'));
    for(const s of [0,PI])for(let i=0;i<10;i++){
      const P=(k,q,z)=>[m+q*Math.cos(s+k*PI/10),33.72+q*Math.sin(s+k*PI/10),z];
      kit.face(G,[P(i,.38,.06),P(i,.48,.16),P(i+1,.48,.16),P(i+1,.38,.06)],lead);kit.face(G,[P(i,.48,.16),P(i,.58,.02),P(i+1,.58,.02),P(i+1,.48,.16)],lead);
    }
    for(const s of [.14,w-.14])kit.bracket(G,s-.12,s+.12,[[0,31],[.28,31.05],[.34,31.3],[.2,31.7],[.14,32.4],[.2,32.9],[.34,33.3],[.34,33.5],[0,33.55]],stone);
  }
}

// ---- what the streets do not see ----------------------------------------------------------------

function body(c){
  const {kit,S,E,N,W,centre,light,foot}=c;
  const roof=PALMER_ROOF;
  const holes=F=>{const out=[];if(light)return out;const n=Math.floor(F.w/4.2);for(const y of [5,9.2,12.7,17.2,20.3,24.6])for(let i=0;i<n;i++){const s=(i+.5)*F.w/n;out.push({l:s-.6,r:s+.6,b:y,t:y+1.9});}return out;};
  const east=frame(along(E,0),along(N,0));
  for(const F of [S,east]){
    const h=holes(F);
    kit.wall(F,0,F.w,foot,roof+.3,0,rear,h);
    for(const q of h)kit.pane(F,q.l,q.r,q.b,q.t,0);
  }
  // The roof, inside the mansards and round the tower's shoulder.
  const q=[along(W,16,-1.8),along(S,1,-.02),along(S,S.w-.02,-.02),along(N,.02,-1.8),along(N,N.w-12.6,-1.8)];
  kit.poly([...q].map(p=>[p[0],roof,p[1]]),lead);
  const sh=[along(W,10.4,-2),along(W,16,-1.8),along(N,N.w-12.6,-1.8),along(N,N.w-7,-2)];
  kit.poly([centre,...sh].map(p=>[p[0],roof,p[1]]),lead);
  // Long stacks of brick that stood behind the slate, and the skylight of the great stair.
  const block=(F,l,r,d0,d1,b,t,m)=>kit.box(F,l,r,b,t,d0,d1,m,{foot:false})||kit.face(F,[[r,b,d0],[l,b,d0],[l,t,d0],[r,t,d0]],m);
  // Each is a broad, thin rank of flues standing along State Street, with a row of pots on top.
  for(const [l,r,t] of [[22.6,27,36.6],[33.6,37.7,36.8],[44.9,48.4,36],[54.4,58.2,35.2],[63.2,66.8,34.6]]){
    block(W,l,r,-5.9,-4.8,roof,t,chimney);
    if(light)continue;
    const q=[along(W,l,-5.9),along(W,l,-4.8),along(W,r,-4.8),along(W,r,-5.9)];
    kit.sweep(q,[[0,t-.5],[.12,t-.42],[.12,t-.06],[0,t]],chimney,{closed:true});
    const k=Math.round((r-l)/.42);
    for(let i=0;i<k;i++)kit.turned(along(W,l+(i+.5)*(r-l)/k,-5.35),[[.17,t-.02],[.14,t+.5],[.18,t+.56],[.18,t+.66],[.1,t+.66]],pot,{segments:7,cap:false});
    // Shallow pilasters mark the flues.
    for(let i=1;i<k;i+=2)kit.box(W,l+i*(r-l)/k-.09,l+i*(r-l)/k+.09,roof,t-.5,-4.8,-4.74,chimney,{foot:false,top:false});
  }
  block(W,34,46,-34,-22,roof,roof+1.2,lead);
  // A dark lining a little way in, so no daylight shows at the joints of the fronts.
  kit.rect(W,11.2,W.w-.1,foot,23.4,-.7,finish('#191817'));kit.rect(N,.1,N.w-7.8,foot,23.4,-.7,finish('#191817'));
  // Flagstones on the strip between the Monroe Street wall and the edge of the plot.
  const strip=[along(N,0,SETBACK),along(N,0,0),along(N,N.w-4,0),along(N,N.w-.1,SETBACK)];
  kit.poly([strip[0],strip[1],strip[2],strip[3]].reverse().map(p=>[p[0],.03,p[1]]),finish('#9b958a','stone'));
}
