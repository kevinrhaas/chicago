// SPDX-License-Identifier: GPL-3.0-or-later
// The Palmer House, State and Monroe (John M. Van Osdel, opened 1873-75), as it stood until 1925.
// The State Street front and the corner tower are measured from two photographs, of 1888 and of the
// 1920s, fitted together; the Monroe front follows them where it shows and the opening engraving
// for its order of parts. The cameras and measurements are in
// data/traces/fairgrounds/1893/landmark-views/palmer_house.json.
import { createFacadeKit, finish, tone, frame, along } from './facade-kit-1893.js';
import { lettering } from './fair-signs-1893.js';

/** The flat roof behind the mansards. */
export const PALMER_ROOF=28.7;
// The photographs put the Monroe Street wall this far inside the plot's north line.
const SETBACK=3.4, TOWER={s:8.28,e:4.88,r:4.75};

const stone=finish('#7b766d','dressed'), stoneDark=finish('#5c5750','dressed'), pale=finish('#89837a','dressed');
const slate=finish('#5c5b5a','slate'), lead=finish('#5d605d','metal'), sash=finish('#3b2f25'), iron=finish('#3b3c3a','metal');
const wood=finish('#4c3626'), rear=finish('#857763','brick'), chimney=finish('#665a50','brick'), granite=finish('#5f5b55','dressed');
const canvas=finish('#b9ad92'), gilt='#cfae62';
// Floor by floor: sill and head of the four hotel floors under the mansard.
const TIERS=[{base:9.0,cap:14.7,top:15.5,rows:[[9.1,11.45],[12.65,14.72]]},{base:17.1,cap:21.95,top:22.75,rows:[[17.25,19.1],[20.12,22.02]]}];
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
  const shaft=[];
  if(banded){ // blocks and drums by turns on the street floor
    const n=7;
    for(let i=0;i<n;i++){const a=y0+.35+(h-.35)*i/n,b=y0+.35+(h-.35)*(i+1)/n,q=i%2?r:r*1.16;shaft.push([q,a+.02],[q,b-.02],[r*.96,b-.01]);}
  }else shaft.push([r,y0+.36],[r*.99,y0+.3+h*.4],[r*.87,cap-.06]);
  kit.turned(p,[[r*1.42,y0],[r*1.42,y0+.1],[r*1.12,y0+.2],[r*1.22,y0+.28],[r*1.02,y0+.35],...shaft,
    [r*.98,cap-.02],[r*.9,cap+.03]],m,{segments:12,cap:false});
  const H=top-cap;
  kit.turned(p,[[r*.9,cap+.03],[r*1.22,cap+H*.34],[r*1.02,cap+H*.38],[r*1.42,cap+H*.72],[r*1.2,cap+H*.76],[r*1.5,cap+H*.86],[r*1.5,top]],m,{segments:10,cap:false});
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
  const e=.17,o=.09;
  kit.box(F,l-e,l,b,t,d,d+o,pale,{foot:false,top:false});kit.box(F,r,r+e,b,t,d,d+o,pale,{foot:false,top:false});
  // The head of each frame rises in a shallow curve with a carved key.
  const k=8,head=i=>t+.2+.09*Math.sin(PI*i/k);
  for(let i=0;i<k;i++){const a=l-e+(r-l+2*e)*i/k,z=l-e+(r-l+2*e)*(i+1)/k;kit.face(F,[[a,t,d+o],[z,t,d+o],[z,head(i+1),d+o],[a,head(i),d+o]],pale);kit.face(F,[[a,head(i),d+o],[z,head(i+1),d+o],[z,head(i+1),d],[a,head(i),d]],pale);}
  kit.face(F,[[l,t,d+o],[l,t,d],[r,t,d],[r,t,d+o]],pale);
  kit.bracket(F,x-.1,x+.1,[[d,t-.02],[d+.12,t+.04],[d+.2,t+.26],[d+.2,t+.34],[d,t+.36]],pale);
  kit.box(F,l-e-.06,r+e+.06,b-.15,b,d,d+.17,pale);
  if(small)return;
  if(cap==='none')return;
  const y=t+.4;
  for(const q of [l-e+.02,r+e-.02])kit.bracket(F,q-.09,q+.09,[[d,y-.55],[d+.06,y-.5],[d+.1,y-.3],[d+.24,y-.06],[d+.26,y],[d,y]],pale);
  const P=[along(F,l-e-.1,d),along(F,r+e+.1,d)];
  kit.sweep(P,[[0,y],[.24,y],[.27,y+.05],[.34,y+.13],[.34,y+.18],[0,y+.21]],pale);
  if(cap==='pediment'){ // a low broken pediment with a tuft of carving in the gap
    for(const s of [-1,1]){
      const A=x+s*(w/2+e+.1),B=x+s*.34,q=s<0?[A,B]:[B,A],h=s<0?[0,.34]:[.34,0];
      kit.face(F,[[q[0],y+.2,d+.24],[q[1],y+.2,d+.24],[q[1],y+.22+h[1],d+.24],[q[0],y+.22+h[0],d+.24]],pale);
      kit.face(F,[[q[0],y+.22+h[0],d+.24],[q[1],y+.22+h[1],d+.24],[q[1],y+.22+h[1],d],[q[0],y+.22+h[0],d]],pale);
      const z=s<0?q[1]:q[0];
      kit.face(F,s<0?[[z,y+.2,d+.24],[z,y+.2,d],[z,y+.56,d],[z,y+.56,d+.24]]:[[z,y+.2,d],[z,y+.2,d+.24],[z,y+.56,d+.24],[z,y+.56,d]],pale);
    }
    kit.turned(along(F,x,d+.14),[[.12,y+.2],[.2,y+.32],[.16,y+.5],[.06,y+.66],[.01,y+.72]],pale,{segments:10});
  }
}

/** The four hotel floors over a run of wall. `bays` are [centre, width, lights, kind];
 *  `columns` single engaged columns; `piers` the ends where a pair stands forward. */
function floors(c,F,a,b,bays,columns,piers){
  const {kit,light}=c,holes=[],OUT=.78;
  for(const tier of TIERS)tier.rows.forEach(([lo,hi],j)=>{for(const [x,w] of bays)holes.push({l:x-w/2,r:x+w/2,b:lo,t:hi,x,w,j});});
  kit.wall(F,a,b,8.9,24,0,stone,holes);
  TIERS.forEach((tier,k)=>tier.rows.forEach(([lo,hi],j)=>{
    for(const [x,w,n] of bays)framed(c,F,x,w,lo,hi,0,{lights:n,cap:j?'none':k?'flat':'pediment',small:!!j});
  }));
  TIERS.forEach((tier,k)=>{
    for(const s of columns)column(c,along(F,s,.1),tier.base,tier.cap,tier.top,.27);
    for(const [l,r] of piers){
      // Paired columns before a solid pier, on a shared pedestal.
      if(!light){
        for(const s of [l+.42,r-.42])column(c,along(F,s,.38),tier.base+.05,tier.cap,tier.top,.3);
        kit.box(F,l+.04,r-.04,tier.base-.85+(k?.25:0),tier.base+.05,0,OUT-.04,stone,{foot:false});
      }else kit.box(F,l+.1,r-.1,tier.base-.6,tier.top,0,OUT-.14,stone,{foot:false,top:false});
    }
  });
  course(c,F,a,b,piers,OUT,mould(15.5,1.1,.5,light),stone);
  course(c,F,a,b,piers,OUT,mould(22.75,1.25,.75,light),stone);
  if(light)return;
  const gaps=[];let x=a;for(const [l,r] of piers){if(l>x+.3)gaps.push([x,l]);x=Math.max(x,r);}if(b>x+.3)gaps.push([x,b]);
  for(const [l,r] of gaps)kit.dentils(F,l+.1,r-.1,23.35,23.56,.1,.4,.16,.34,stone);
  // Panels beneath the second row of each order.
  for(const [q,w] of bays)for(const y of [11.98,19.62])kit.box(F,q-w/2+.1,q+w/2-.1,y+(y<15?.32:.06),y+(y<15?.5:.4),0,.05,pale);
}

/** Slate slope with a dormer two windows high over each bay. */
function mansard(c,F,a,b,bays,{open=[true,true]}={}){
  const {kit,light}=c,y0=24,y1=28.45,d0=-.12,d1=-1.75;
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
      for(const [v,z] of [[24.35,25.75],[26.5,28.25]])kit.pane(F,x-.7,x+.7,v,z,.045,{blinds:-1});
      continue;
    }
    const w=Math.min(1.5,w0),l=x-w/2-.2,r=x+w/2+.2,f=.06,head=28.15,R=(r-l)/2;
    const holes=[{l:x-w/2,r:x+w/2,b:24.35,t:25.75},{l:x-w/2+.14,r:x+w/2-.14,b:26.5,t:28.25}];
    kit.wall(F,l,r,y0,head,f,stone,holes.map(h=>({...h,t:Math.min(h.t,head)})));
    kit.window(F,holes[0].l,holes[0].r,24.35,25.75,f,{wallFinish:stoneDark,sash,lights:2,depth:.2});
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
      kit.box(F,x-w/2-.08,x+w/2+.08,24.2,24.35,f,f+.14,pale);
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
  for(const [x,w] of bays)holes.push({l:x-w/2,r:x+w/2,b:24.7,t:27.1});
  kit.wall(F,a,b,24,28,0,stone,holes);
  for(const [x,w,n] of bays){
    const many=Math.max(2,n),p=(w+.2)/many;
    for(let i=0;i<many;i++){const l=x-w/2+i*p,r=l+p-.2,R=(r-l)/2;
      kit.archedWindow(F,l,r,24.7,27.1-R,0,{wallFinish:stoneDark,sash,ring:pale,ringWidth:.16,ringOut:.08,depth:.3});
      if(i<many-1)kit.wall(F,r,r+.2,24.7,27.1,0,stone);}
    if(!light)kit.box(F,x-w/2-.2,x+w/2+.2,24.5,24.7,0,.2,pale);
  }
  for(const [l,r] of piers)for(const s of [l+.45,r-.45])kit.bracket(F,s-.17,s+.17,light?[[0,24],[.7,24.1],[.35,26],[1,28],[0,28]]:
    [[0,24.02],[.6,24.04],[.72,24.2],[.7,24.45],[.52,24.75],[.36,25.2],[.3,25.8],[.34,26.4],[.52,26.9],[.8,27.3],[.96,27.65],[.96,27.95],[0,28]],stone);
  kit.sweep(stepped(F,a,b,[],0),light?[[0,28],[1.1,28.3],[1.25,28.9],[0,29]]:[[0,27.95],[.1,28],[.1,28.2],[.9,28.28],[.95,28.4],[1.1,28.5],[1.25,28.66],[1.3,28.8],[1.3,28.9],[0,29]],stone);
  if(!light)kit.dentils(F,a+.1,b-.1,28.0,28.26,.1,.8,.2,.62,pale);
  const back=-6;
  kit.face(F,[[a,29,0],[b,29,0],[b,29,back],[a,29,back]],lead);
  for(const s of [a,b])kit.face(F,s===a?[[a,24,back],[a,24,0],[a,29,0],[a,29,back]]:[[b,24,0],[b,24,back],[b,29,back],[b,29,0]],stone);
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
  for(const [l,r] of inner)holes.push({l:l+.14,r:r-.14,b:.5,t:4.15},{l:l+.2,r:r-.2,b:5.0,t:7.25});
  for(const [l,r] of skip)holes.push({l,r,b:foot,t:7.3,through:true});
  kit.wall(F,a,b,foot,8.9,0,granite,holes);
  inner.forEach(([l,r],i)=>{
    const n=Math.max(1,Math.round((r-l)/1.35));
    const entry=n>=3&&i%2===1;
    kit.window(F,l+.14,r-.14,.5,4.15,0,{wallFinish:stoneDark,sash:wood,sill:granite,lights:n,hung:false,transom:3.3,mullion:.12,depth:entry?.5:.3,blinds:0});
    kit.window(F,l+.2,r-.2,5,7.25,0,{wallFinish:stoneDark,sash:wood,lights:n,hung:true,mullion:.16,depth:.3,blinds:.3});
    if(!light)kit.box(F,l,r,4.3,4.85,0,.16,wood); // a sign board over each shop
    if(awn(i))kit.awning(F,l+.1,r-.1,4.28,1.35,1.9,canvas,.1);
  });
  for(const [l,r] of piers){
    if(light){kit.box(F,l+.1,r-.1,foot,7.7,0,OUT-.14,granite,{foot:false,top:false});continue;}
    kit.box(F,l,r,foot,.75,0,OUT+.06,granite,{foot:false});
    for(const s of [l+.42,r-.42])column(c,along(F,s,.38),.75,7.1,7.7,.33,granite,true);
  }
  if(!light)for(const s of posts)column(c,along(F,s,.02),.3,7.1,7.7,.2,iron);
  course(c,F,a,b,piers,OUT,mould(7.7,1.25,.55,light),stone);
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
  if(!light)balustrade(c,[along(F,13.9,.3),along(F,29.6,.3)],8.95,.0);
}

/** The blind pedestal beside the tower, with a sunk panel and a little curved hood. */
function shoulder({kit,light},F,l,r,x){
  kit.box(F,l,r,24,28.3,-2.4,-.1,stone,{foot:false});
  const a=x-.72,b=x+.72,n=light?4:10;
  kit.box(F,a,b,24,28.3,-.1,.32,stone,{foot:false,top:false});
  const head=kit.arch(x,28.3,.95,.62,n);
  kit.face(F,[...head].reverse().map(([s,y])=>[s,y,.42]),pale);
  for(let i=0;i<n;i++){const [s0,y0]=head[i],[s1,y1]=head[i+1];kit.face(F,[[s0,y0,.42],[s1,y1,.42],[s1,y1,-2.4],[s0,y0,-2.4]],lead);}
  kit.face(F,[[x-.95,28.3,-.1],[x+.95,28.3,-.1],[x+.95,28.3,.42],[x-.95,28.3,.42]],stoneDark);
  if(light)return;
  kit.box(F,a-.06,b+.06,24,24.5,-.1,.42,stone,{foot:false});
  for(const [p,q,y0,y1] of [[a+.1,a+.24,24.9,27.9],[b-.24,b-.1,24.9,27.9],[a+.1,b-.1,24.76,24.9],[a+.1,b-.1,27.9,28.04]])kit.box(F,p,q,y0,y1,.32,.39,pale);
}

/** The dark angle where a front turns in to meet the drum of the tower. */
function link({kit,foot},F,l,r,side){
  const d=-1.7,s=side>0?r:l;
  kit.wall(F,l,r,foot,PALMER_ROOF,d,stoneDark);
  const q=[[s,foot,d],[s,foot,0],[s,24,0],[s,24,d]];
  kit.face(F,side>0?q:q.reverse(),stone);
}

/** The guests' entrance: coupled banded columns carry an entablature and a curved pediment whose
 *  halves leave room for a group of draped figures. */
function portico(c,F,l,r){
  const {kit,foot,light}=c,out=2.3,m=(l+r)/2;
  kit.box(F,l-.1,r+.1,foot,.12,-2.2,out+.35,granite,{foot:false});
  // The passage in.
  kit.face(F,[[l+.2,foot,0],[l+.2,foot,-2.2],[l+.2,7.3,-2.2],[l+.2,7.3,0]],stoneDark);
  kit.face(F,[[r-.2,foot,-2.2],[r-.2,foot,0],[r-.2,7.3,0],[r-.2,7.3,-2.2]],stoneDark);
  kit.face(F,[[l+.2,7.3,0],[l+.2,7.3,-2.2],[r-.2,7.3,-2.2],[r-.2,7.3,0]],stoneDark);
  kit.sashes(F,l+.2,r-.2,.12,3.1,-2.2,{sash:wood,lights:4,hung:false,bar:.13,blinds:0});
  kit.sashes(F,l+.2,r-.2,3.1,7.3,-2.2,{sash:wood,lights:3,hung:false,bar:.1,transom:5.4,blinds:0});
  const a=l-1.9,b=r+1.9;
  for(const s of [a+.5,l-.45,r+.45,b-.5]){
    kit.box(F,s-.5,s+.5,foot,.95,out-1.1,out+.1,granite,{foot:false});
    column(c,along(F,s,out-.5),.95,6.5,7.15,.36,granite,true);
  }
  const box=[along(F,a,.2),along(F,a,out),along(F,b,out),along(F,b,.2)];
  kit.sweep(box,mould(7.15,1.75,.5,light),stone);
  kit.face(F,[[a,7.15,0],[b,7.15,0],[b,7.15,out],[a,7.15,out]],stoneDark);
  kit.face(F,[[a,8.9,out],[b,8.9,out],[b,8.9,0],[a,8.9,0]],lead);
  // Two halves of a segmental pediment.
  const n=light?3:9,R=3.9,h=1.5;
  for(const s of [-1,1])for(let i=0;i<n;i++){
    const t0=PI*(.02+.27*i/n),t1=PI*(.02+.27*(i+1)/n),P=(t,k)=>[m+s*(R+k)*Math.cos(t),8.9+(h+k*.8)*Math.sin(t)*1.25];
    const q=[P(t0,-.35),P(t1,-.35),P(t1,.18),P(t0,.18)],o=x=>x.map(v=>[...v,out+.1]);
    const turn=x=>s<0?x:[...x].reverse();
    kit.face(F,turn(o(q)),pale);
    kit.face(F,turn([[...q[3],out+.1],[...q[2],out+.1],[...q[2],.3],[...q[3],.3]]),lead);
    kit.face(F,turn([[...q[1],out+.1],[...q[0],out+.1],[...q[0],.3],[...q[1],.3]]),stoneDark);
  }
  if(light)return;
  // The group: one figure upright and two at rest against the curves, in turned and draped masses.
  const p=(s,d)=>along(F,s,d);
  const draped=(s,d,y,k,lean=0)=>{
    kit.turned(p(s,d),[[.46*k,y],[.5*k,y+.12*k],[.4*k,y+.5*k],[.33*k,y+.95*k],[.36*k,y+1.2*k],[.27*k,y+1.35*k],[.34*k,y+1.55*k],[.38*k,y+1.72*k],[.24*k,y+1.9*k],[.1*k,y+1.96*k],[.09*k,y+2.04*k]],pale,{segments:18,cap:false});
    kit.turned(p(s+lean,d+.02),[[.09*k,y+2.0*k],[.14*k,y+2.08*k],[.17*k,y+2.2*k],[.15*k,y+2.34*k],[.06*k,y+2.43*k],[.01,y+2.45*k]],pale,{segments:14});
  };
  kit.box(F,m-.75,m+.75,8.9,9.5,out-1.6,out-.1,stone,{foot:false});
  draped(m,out-.85,9.5,1.25);
  for(const s of [-1,1]){
    draped(m+s*1.5,out-.8,9.05,.82,s*-.05);
    for(let i=0;i<4;i++)kit.turned(p(m+s*(1.95+i*.33),out-.62),[[.3-i*.045,8.95],[.34-i*.05,9.15],[.27-i*.045,9.5-i*.06],[.08,9.68-i*.09],[.01,9.72-i*.09]],pale,{segments:12});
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
  for(let i=0;i<n;i++)for(const [b,t] of [[5,7.2],[9.4,11.4],[12.8,14.7],[16.2,18],[19.5,21.2]])wing.push({l:(i+.5)*p-.95,r:(i+.5)*p+.95,b,t});
  const shop=Array.from({length:n},(_,i)=>({l:i*p+.3,r:(i+1)*p-.3,b:.5,t:4.1}));
  kit.wall(F,0,E(end),c.foot,22.9,0,stone,[...wing,...shop]);
  for(const h of wing)framed(c,F,(h.l+h.r)/2,h.r-h.l,h.b,h.t,0,{cap:'none',small:true});
  for(const h of shop)kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:stoneDark,sash:wood,lights:2,hung:false,transom:3.3,depth:.3,blinds:0});
  kit.sweep([along(F,0),along(F,E(end))],mould(22.6,1.2,.7,light),stone);
  kit.sweep([along(F,0),along(F,E(end))],mould(7.7,1,.4,light),stone);
}

/** The iron and glass canopy at the ladies' entrance on Monroe Street, with its two lamps. */
function canopy(c,F,l,r){
  const {kit,foot,light}=c,out=3.1,y=4.9;
  kit.face(F,[[l+.3,foot,0],[l+.3,foot,-1.4],[l+.3,7.3,-1.4],[l+.3,7.3,0]],stoneDark);
  kit.face(F,[[r-.3,foot,-1.4],[r-.3,foot,0],[r-.3,7.3,0],[r-.3,7.3,-1.4]],stoneDark);
  kit.face(F,[[l+.3,7.3,0],[l+.3,7.3,-1.4],[r-.3,7.3,-1.4],[r-.3,7.3,0]],stoneDark);
  kit.sashes(F,l+.3,r-.3,.08,7.3,-1.4,{sash:wood,lights:4,hung:false,transom:3.2,bar:.11,blinds:0});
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
function letters(kit,F,text,x,y,d,width,height,color=gilt){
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
      const shop=[{b:.5,t:4.15},{b:5,t:7.25}].map(h=>({l:open?.08:.25,r:G.w-(open?.08:.25),...h}));
      const use=open?shop:[];
      kit.wall(G,0,G.w,foot,8.9,0,granite,use);
      for(const h of use)kit.window(G,h.l,h.r,h.b,h.t,0,{wallFinish:stoneDark,sash:wood,depth:.25,hung:h.b>1,transom:h.b<1?3.3:0,blinds:h.b<1?0:.3});
      const rows=[[9.0,11.25],[12.84,14.66],[17.29,18.9],[20.28,22.1]].map(([b,t])=>({l:i===1?.12:.1,r:G.w-(i===1?.1:.12),b,t}));
      const arched={l:.14,r:G.w-.14,b:24.3,t:26.55},upper={l:.16,r:G.w-.16,b:27.35,t:29.05};
      const holes=open?[...rows,arched,upper]:[];
      kit.wall(G,0,G.w,8.9,29.5,0,stone,holes);
      if(!open)return;
      for(const h of rows)kit.window(G,h.l,h.r,h.b,h.t,0,{wallFinish:stoneDark,sash,depth:.3,blinds:.3});
      kit.archedWindow(G,arched.l,arched.r,arched.b,arched.t-(arched.r-arched.l)/2,0,{wallFinish:stoneDark,sash,ring:pale,ringWidth:.13,ringOut:.07,depth:.3,blinds:.3});
      kit.window(G,upper.l,upper.r,upper.b,upper.t,0,{wallFinish:stoneDark,sash,depth:.28,blinds:.3});
    });
    if(light||u<0||u>1)continue;
    // Moulded frames bend round each pair of lights.
    const part=(r,k=.7)=>Array.from({length:7},(_,i)=>at(u+(1-2*i/6)*k*.25,r));
    for(const [b,t,cap] of [[9.0,11.25,1],[12.84,14.66,0],[17.29,18.9,1],[20.28,22.1,0]]){
      kit.sweep(part(R),[[0,t+.02],[.08,t+.04],[.1,t+.2],[.06,t+.26],[0,t+.28]],pale,{curved:true});
      kit.sweep(part(R),[[0,b-.2],[.06,b-.18],[.16,b-.1],[.16,b-.02],[0,b]],pale,{curved:true});
      if(cap&&t>12)kit.sweep(part(R,.78),[[0,t+.34],[.1,t+.36],[.3,t+.48],[.34,t+.56],[.34,t+.62],[0,t+.66]],pale,{curved:true});
    }
    // A stone balcony on consoles at the third floor, and a low one at the floor above the shops.
    kit.sweep(part(R,.8),[[0,11.9],[.1,11.92],[.3,12.06],[.52,12.1],[.52,12.2],[0,12.22]],pale,{curved:true});
    kit.sweep(part(R+.44,.79),[[0,12.2],[0,12.72],[.05,12.74],[.05,12.82],[-.1,12.82],[-.1,12.2]],pale,{curved:true});
    for(const q of [.72,0,-.72]){const G=frame(at(u+q*.25+.03,R),at(u+q*.25-.03,R));kit.bracket(G,0,G.w,[[0,11.3],[.1,11.36],[.16,11.6],[.44,11.86],[.46,11.94],[0,11.94]],pale);}
  }
  for(const u of posts){
    column(c,at(u,R+.3),.75,7.1,7.7,.36,granite,true);
    column(c,at(u,R+.28),9.05,14.66,15.46,.31);column(c,at(u,R+.28),17.2,21.94,22.74,.31);
    if(light)continue;
    const k=.085;
    for(const [b,t,m] of [[foot,.75,granite],[8.9,9.1,stone],[16.6,17.25,stone]])kit.sweep([at(u+k,R),at(u+k,R+.72),at(u-k,R+.72),at(u-k,R)],[[0,b],[0,t]],m);
    kit.poly([at(u+k,R),at(u+k,R+.72),at(u-k,R+.72),at(u-k,R)].map(p=>[p[0],.75,p[1]]),granite);
    // Half figures rise out of scrolled consoles between the arched windows, and carry the cornice.
    const G=frame(at(u+.07,R),at(u-.07,R));
    kit.bracket(G,0,G.w,[[0,24.05],[.5,24.08],[.6,24.25],[.55,24.5],[.34,24.8],[.3,25.2],[.42,25.5],[0,25.6]],stone);
    kit.turned(at(u,R+.24),[[.14,25.1],[.2,25.5],[.24,26],[.3,26.3],[.33,26.5],[.24,26.72],[.1,26.8],[.09,26.88]],stone,{segments:14,cap:false});
    kit.turned(at(u,R+.3),[[.08,26.85],[.15,26.95],[.18,27.08],[.15,27.24],[.05,27.34],[.01,27.36]],stone,{segments:12});
    kit.bracket(G,0,G.w,[[0,27.5],[.3,27.55],[.36,27.8],[.3,28.3],[.42,28.8],[.8,29.2],[.9,29.45],[0,29.5]],stone);
  }
  // The round entablatures, deep enough to stand over the columns.
  const over=(y,h,out)=>light?[[0,y],[.62,y],[.62,y+h*.6],[out,y+h*.8],[out,y+h*.95],[0,y+h]]:
    [[0,y],[.62,y],[.62,y+h*.16],[.66,y+h*.18],[.66,y+h*.32],[.61,y+h*.35],[.61,y+h*.56],[.7,y+h*.6],[.74,y+h*.68],[out-.12,y+h*.74],[out-.1,y+h*.84],[out,y+h*.92],[out,y+h*.97],[0,y+h]];
  ring(over(7.7,1.15,1.05),stone);ring(over(15.46,1.1,1.05),stone);ring(over(22.74,1.25,1.3),stone);
  ring(light?[[0,29.1],[1.1,29.6],[1.4,30.1],[1.4,30.4],[-.3,30.6]]:[[0,29.1],[.1,29.14],[.12,29.4],[.3,29.46],[.95,29.62],[1,29.8],[1.05,29.92],[1.18,30.12],[1.22,30.28],[1.22,30.4],[1.05,30.48],[-.3,30.66]],stone);
  if(!light){
    balustrade(c,arc(R+.72,1.62,-.62,40),8.87);
    balustrade(c,arc(R+.72,1.62,-.62,40),16.56);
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
  for(const [l,r] of [[19.2,20.1],[28,28.9],[54.5,55.4],[62.4,63.3]]){
    block(W,l,r,-10.5,-5.2,roof,35.6,chimney);
    if(!light)kit.sweep([along(W,l,-5.2),along(W,r,-5.2)],[[0,35.1],[.12,35.2],[.12,35.45],[0,35.6]],chimney);
  }
  for(const e of [16.5,22.5,63,69])block(N,N.w-e-.9,N.w-e,-10,-5.4,roof,32.6,chimney);
  block(W,34,46,-34,-22,roof,roof+1.2,lead);
  // Flagstones on the strip between the Monroe Street wall and the edge of the plot.
  const strip=[along(N,0,SETBACK),along(N,0,0),along(N,N.w-4,0),along(N,N.w-.1,SETBACK)];
  kit.poly([strip[0],strip[1],strip[2],strip[3]].reverse().map(p=>[p[0],.03,p[1]]),finish('#9b958a','stone'));
}
