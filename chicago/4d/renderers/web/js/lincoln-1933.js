// Lincoln Group on the 1933 grounds. Sanborn image 3, Newberry 416716,
// 415272, 417475 and 417580. See LINCOLN.md for the roof and screen interpretations.
import { facadeFrame } from './exhibition-facades-1933.js';
import { logWork, tone } from './log-walls-1933.js';
import { lampRow } from './night-lamps-1933.js';

const mix = (a,b,t=.5) => a.map((x,i)=>x+(b[i]-x)*t);
const cream='#f1dfb9', shade='#46372c', dark='#282d2d', eaves='#755538';
const buff='#e0b88a', board='#e8c599';

function perimeter(pts,visit) {
  // The two outlines in the trace run clockwise.
  pts.forEach((p,i)=>visit(pts[(i+1)%pts.length],p,i));
}

// Segmental heads, both at the upper windows and above the cornice.
// Join the face and return at the crown so the silhouette holds in profile.
function arch(ctx,f,x,r,y,rise,tint,projection,cap) {
  const {at,vertex,light}=ctx;
  const n=light?8:18;
  const front=projection, back=cap?-.13:0;
  const h=t=>at(y+rise*(1-t*t));
  const span=(t,d)=>f.xy(x+r*t,d);
  for(let i=0;i<n;i++) {
    const a=2*i/n-1,b=2*(i+1)/n-1;
    const l=span(a,front),u=span(b,front);
    vertex(f.xy(x,front),at(y),tint);vertex(u,h(b),tint);vertex(l,h(a),tint);
    if (!cap) continue;
    const p=span(a,back),q=span(b,back);
    vertex(f.xy(x,back),at(y),tint);vertex(p,h(a),tint);vertex(q,h(b),tint);
    const hi=.13;
    vertex(l,h(a),shade);vertex(u,h(b),shade);vertex(u,h(b)+hi,shade);
    vertex(l,h(a),shade);vertex(u,h(b)+hi,shade);vertex(l,h(a)+hi,shade);
    vertex(l,h(a)+hi,eaves);vertex(u,h(b)+hi,eaves);vertex(q,h(b)+hi,eaves);
    vertex(l,h(a)+hi,eaves);vertex(q,h(b)+hi,eaves);vertex(p,h(a)+hi,eaves);
  }
}

function openings(ctx,f,x,y,door,upper,scale=1) {
  const r=(door ? .54 : .4)*scale, lo=door ? .05 : y-(upper ? 1.53 : 1.76);
  const {panel,ledge}=f;
  const curved=door||upper;
  // The sash sits back behind a casing that stands off the boards.
  const {box,quad}=ctx.logs, sash=.05, proud=.13, trim=.085, back='#6b4f38';
  const head=u=>curved?y+.21*(1-((u-x)/r)**2):y;
  panel(x-r,x+r,lo,y,door?'#c9ae84':'#39474b',sash);
  if(curved)arch(ctx,f,x,r,y,.21,'#39474b',sash);
  box(f,x-r-trim,x-r,lo-.03,y,.01,proud,cream,back);
  box(f,x+r,x+r+trim,lo-.03,y,.01,proud,cream,back);
  quad(f,[x-r,lo,proud],[x-r,lo,sash],[x-r,y,sash],[x-r,y,proud],back);
  quad(f,[x+r,lo,sash],[x+r,lo,proud],[x+r,y,proud],[x+r,y,sash],back);
  if(!curved) {
    box(f,x-r-trim-.03,x+r+trim+.03,y,y+.11,.01,proud+.03,cream,back);
    quad(f,[x-r,y,sash],[x+r,y,sash],[x+r,y,proud],[x-r,y,proud],back);
  } else {
    // Segmental head: the casing follows the curve and its underside shades.
    const n=ctx.light?6:12, R=r+trim, rim=t=>[x+R*t,y+.02+.29*(1-t*t)], eye=t=>[x+r*t,head(x+r*t)];
    for(let i=0;i<n;i++) {
      const s=2*i/n-1,t=2*(i+1)/n-1,a=eye(s),b=eye(t),c=rim(t),d=rim(s);
      quad(f,[...a,proud],[...b,proud],[...c,proud],[...d,proud],cream);
      quad(f,[...a,sash],[...b,sash],[...b,proud],[...a,proud],back);
      quad(f,[...d,proud],[...c,proud],[...c,.01],[...d,.01],cream);
    }
  }
  if(door) {
    // Pair of panelled leaves under a glazed head.
    panel(x-r,x+r,y-.05,y+.03,cream,sash+.05);
    for(const s of [-1,1]) {
      const u=x+s*r/2, w=r/2-.012;
      box(f,u-w,u+w,lo,y-.05,sash,sash+.03,'#c9ae84',back);
      for(let j=0;j<3;j++) {
        const h0=lo+.1+j*(y-lo-.2)/3, h1=lo+(j+1)*(y-lo-.2)/3;
        panel(u-w+.07,u+w-.07,h0,h1,eaves,sash+.032);
        panel(u-w+.09,u+w-.09,h0+.02,h1-.02,'#dcc49c',sash+.034);
      }
    }
    panel(x-.012,x+.012,lo,y-.05,'#3b2c20',sash+.036);
    // T-4638: a lantern on a bracket beside the doors (L-1933-history-lamplight-4638).
    const u=x+r+trim+.2, h=y-.12;
    box(f,u-.075,u+.075,h-.25,h,.17,.32,'#f7edd2');
    box(f,u-.1,u+.1,h,h+.05,.01,.345,'#2c2a28');
    ctx.lit?.(...f.xy(u,.25),{y:ctx.at(h-.12),halo:.62,s:.85});
  } else {
    for(const t of ctx.light?[.5]:[.25,.5,.75]) {
      const h=lo+(y-lo)*t, k=t===.5?.026:.013;
      panel(x-r,x+r,h-k,h+k,cream,t===.5?.09:.075);
    }
    panel(x-.016,x+.016,lo,curved?y+.18:y,cream,.078);
  }
  if(!door)box(f,x-r-trim-.04,x+r+trim+.04,lo-.1,lo-.03,.01,.18,cream,back);
}

// At the rear the siding continues through two arched frames on
// each end. See NBY 415272 at the north and 417475 at the south.
function blindArch(ctx,f,x,y,scale=1) {
  const r=.4*scale, lo=y-1.53;
  f.panel(x-r-.066,x+r+.066,lo-.05,y,cream,.058);
  f.panel(x-r,x+r,lo,y,board,.069);
  arch(ctx,f,x,r+.066,y,.23,cream,.058);
  arch(ctx,f,x,r,y,.164,board,.069);
  f.panel(x-r-.088,x+r+.088,lo-.065,lo,eaves,.093);
  if(!ctx.light) {
    for(let k=Math.ceil(lo/.164);k*.164<y;k++) {
      const base=k*.164;
      f.panel(x-r,x+r,base,base+.025,'#9c7350',.077);
      f.panel(x-r,x+r,base+.025,base+.043,'#e0bd90',.078);
    }
  }
}

// Lapped siding: each board leans out over the one below and shades it.
const siding=['#efcea3','#e6c297','#f4d7ae','#e2bc90'];
function clapboard(ctx,f,lo,high,step) {
  const {quad,hash}=ctx.logs, k=ctx.light?1.7:1;
  const n=Math.round((high-lo)/(step*k)), dy=(high-lo)/n;
  for(let j=0;j<n;j++) {
    const y=lo+j*dy, tint=siding[Math.floor(hash(j+f.w)*4)];
    quad(f,[0,y,.036],[f.w,y,.036],[f.w,y+dy,.012],[0,y+dy,.012],tint,tone(tint,.95));
    quad(f,[0,y,.004],[f.w,y,.004],[f.w,y,.036],[0,y,.036],'#6d4d33');
    f.panel(0,f.w,y,y+(ctx.light?.024:.016),'#8d6644',.0365);
  }
}

// NBY 415272 and 417475. The dark capitals follow the top of each
// segmental head, with the outer strokes inclined towards its centre.
function wigwamSign(ctx,f,y,side) {
  const {at,vertex,light}=ctx, x=f.w/2, r=side?2.72:3.58;
  arch(ctx,f,x,r,y,1.26,board,.047,true);
  if(!light) for(let k=1;k<=7;k++) {
    const base=y+k*.1575, span=r*Math.sqrt(1-(base+.025-y)/1.26)-.027;
    f.panel(x-span,x+span,base,base+.023,'#99714d',.055);
    f.panel(x-span,x+span,base+.023,base+.035,'#e0bd90',.057);
  }
  // Lay each letter out tangent to the arch. Coordinates run from 0 to
  // 640 across the inscription, with a cap height of 100 units.
  const glyph=mid=>{
    const a=(mid-320)*.00162, angle=Math.atan(-2.52*a/r);
    const put=(u,v)=>{
      const dx=u*r*.00162, dy=(v-100)*(side?.00362:.0041);
      const across=x+r*a+dx*Math.cos(angle)-dy*Math.sin(angle);
      const height=y+1.26*(1-a*a)-.088+dx*Math.sin(angle)+dy*Math.cos(angle);
      vertex(f.xy(across,.073),at(height),'#221d17');
    };
    return (a,b,c,d)=>{
      put(...a);put(...b);put(...c);put(...a);put(...c);put(...d);
    };
  };
  for(const mid of [55,346]) {
    const w=glyph(mid);
    w([-55,100],[-32,0],[-12,0],[-34,100]);
    w([-32,0],[-12,0],[9,85],[-8,85]);
    w([-9,85],[12,0],[32,0],[8,85]);
    w([12,0],[32,0],[55,100],[34,100]);
  }
  glyph(142)([-10,0],[10,0],[10,100],[-10,100]);
  const g=glyph(222), n=light?12:23;
  const arc=(i,t)=>{
    const theta=(.23+1.66*i/n)*Math.PI;
    return [(47-t)*Math.cos(theta),50+(50-t)*Math.sin(theta)];
  };
  for(let i=0;i<n;i++) g(arc(i,0),arc(i+1,0),arc(i+1,20),arc(i,20));
  g([0,38],[45,38],[45,55],[0,55]);
  g([25,22],[45,22],[45,40],[25,40]);
  const a=glyph(470);
  a([-48,0],[-26,0],[10,100],[-10,100]);
  a([26,0],[48,0],[10,100],[-10,100]);
  a([-27,22],[27,22],[27,40],[-27,40]);
  const m=glyph(590);
  for(const t of [-50,30]) m([t,0],[t+20,0],[t+20,100],[t,100]);
  m([-50,100],[-6,21],[11,29],[-30,100]);
  m([-11,29],[6,21],[50,100],[30,100]);
}

// R H D Co. 415272 shows a pair of filled arches beneath the louvres.
// On the side facing the drive they repeat on the opposite tower.
function towerFace(ctx,f,h,outer) {
  const x=f.w/2;
  for(const k of [.04,f.w-.09]) f.panel(k,k+.05,outer?.21:h,h+2.15,eaves,.043);
  for(const y of outer?[2.54,5.41,h+1.63]:[h+1.63]) {
    const shutter=y>h, lo=shutter?h+.395:y-1.57;
    const tint=shutter?shade:buff;
    f.panel(x-.34,x+.34,lo-.05,y,cream,.057);
    arch(ctx,f,x,.34,y,.278,cream,.057);
    f.panel(x-.278,x+.278,lo,y,tint,.069);
    arch(ctx,f,x,.278,y,.21,tint,.069);
    f.panel(x-.355,x+.355,lo-.071,lo-.023,eaves,.082);
    if(shutter) {
      for(let k=1;k<=6;k++) {
        const b=lo+.196*k;
        f.panel(x-.274,x+.274,b,b+.078,'#ad895b',.086);
        if(!ctx.light) f.panel(x-.274,x+.274,b,b+.023,cream,.091);
      }
    } else {
      f.panel(x-.036,x+.036,lo,y+.2,'#97714b',.08);
      if(!ctx.light) for(let k=1;k<=9;k++) {
        const b=lo+.164*k;
        f.panel(x-.275,x+.275,b,b+.018,'#ae8355',.083);
      }
    }
  }
}

function wigwam(part,ctx) {
  const {pts:p,height_m:h}=part;
  const {at,strip,slab,peak,bottom,frame}=ctx;
  const [a,b,c,d]=p;
  const left=mix(a,d), right=mix(b,c);
  // Sanborn's horizontal division separates a 12 ft single-storey rear
  // from the two-storey front. The postcard shows high side screens.
  const rear=12*.3048;
  slab([d,c,right,left],at(h-.18),'#876749');
  slab([left,right,b,a],at(rear),'#a5825d');
  strip(right,left,at(rear),at(h-.18),buff);
  for(const [u,v,i] of [[d,c,0],[a,d,1],[c,b,2],[b,a,3]]) {
    const f=frame(u,v), w=f.w, side=i===1||i===2;
    const top=i===3?rear:h;
    strip(u,v,bottom,at(top),board);
    clapboard(ctx,f,0,top,.164);
    f.panel(0,w,0,.2,'#988875',.049);
    if(i===3) f.ledge(0,w,top-.145,top,cream,.095,eaves);
    else f.ledge(-.075,w+.075,top-.145,top,cream,.19,eaves);
    if(side) {
      // Inside of the parapet, visible over the step down to the low roof.
      const mid=mix(u,v);
      strip(i===1?mid:v,i===1?u:mid,at(rear),at(h),buff);
    }
    if(i===3) {
      for (let k=1;k<=6;k++) openings(ctx,f,k*w/7,2.64,false,false);
      continue;
    }
    // The door near the rear of the north wall fits between two closely
    // spaced windows. There is no upper window directly over that door.
    if(i===1) {
      [.053,.133,.213,.37,.53,.691].forEach((t,k)=>{
        const scale=k<3?.73:.9;
        openings(ctx,f,t*w,2.54,k===1||k===5,false,scale);
        if(k===0||k===2) blindArch(ctx,f,t*w,5.41,scale);
        else if(k!==1) openings(ctx,f,t*w,5.41,false,true,scale);
      });
    } else for (let k=0;k<(side?6:9);k++) {
      const x=side ? w*(.94-.142*k) : w*(.098+.1005*k);
      openings(ctx,f,x,2.54,side?k===1||k===5:k%3===1,false);
      if(!side || k>2) openings(ctx,f,x,5.41,false,true);
      else if (k>0) blindArch(ctx,f,x,5.41);
    }
    wigwamSign(ctx,f,top,side);
  }

  // Corner boxes, shallow pyramidal caps and slender poles.
  const front=frame(d,c);
  const half=.67;
  for(const x of [half,front.w-half]) {
    const rect=r=>[[x-r,r-half],[x+r,r-half],[x+r,-half-r],[x-r,-half-r]]
      .map(([k,v])=>front.xy(k,v)).reverse();
    const center=front.xy(x,-half);
    perimeter(rect(half),(u,v,i)=>{
      strip(u,v,at(h-.19),at(h+2.16),buff);
      const f=frame(u,v);
      clapboard(ctx,f,h,h+2.16,.155);
      if(i!==0) towerFace(ctx,f,h,i===2||i===(x===half?3:1));
    });
    const cap=rect(.87);
    perimeter(cap,(u,v)=>strip(u,v,at(h+2.16),at(h+2.28),shade));
    peak(cap,at(h+2.16),center,at(h+2.16),shade);
    peak(cap.reverse(),at(h+2.28),center,at(h+2.78),eaves);
    const pole=[[0,.04],[.04,0],[0,-.04],[-.04,0]].map(([de,dn])=>[center[0]+de,center[1]+dn]);
    perimeter(pole,(u,v)=>strip(u,v,at(h+2.66),at(h+6.5),shade));
    slab(pole,at(h+6.5),cream);
  }
}

function hearth(ctx,f,x) {
  // Tapering shoulders of the pale exterior chimney. The lowest run is
  // inset into the wall to keep the approach clear.
  const {at,strip,slab,light}=ctx;
  const rect=(w,d)=>[f.xy(x-w,.18),f.xy(x+w,.18),f.xy(x+w,d),f.xy(x-w,d)].reverse();
  const courses=[[0,1.15,-1.06],[2.96,1.15,-1.06],[4.69,.58,-.9],[5.86,.58,-.9],[5.88,.68,-1],[6.05,.68,-1]];
  for(let i=1;i<courses.length;i++) {
    const [y,w,d]=courses[i-1], [z,u,v]=courses[i];
    const base=rect(w,d), end=rect(u,v);
    perimeter(base,(a,b,j)=>strip(a,b,at(y),at(z),'#a99d87',end[j],end[(j+1)%4]));
    if(i>3)continue;
    // Field stones laid over the bed, on the face toward the court and up
    // the part that clears the roof.
    const face=ctx.frame(f.xy(x-w,.18),f.xy(x+w,.18));
    ctx.logs.rubble({...face,panel:face.panel},w,h=>w+(u-w)*Math.min(1,Math.max(0,(h-y)/(z-y)))-.01,y+.01,z-.01,
      {tints:['#d9cfbb','#cdc1aa','#e2d9c6','#c3b69f'],bed:'#a99d87',course:.2,length:.4,seed:i,d:.035});
    if(i===3)for(const s of [-1,1]) {
      const p=f.xy(x+s*u,s<0?v:.18),q=f.xy(x+s*u,s<0?.18:v),g=ctx.frame(p,q);
      ctx.logs.rubble(g,g.w/2,()=>g.w/2-.01,y+.01,z-.01,{tints:['#cdc1aa','#c3b69f','#d9cfbb'],bed:'#a99d87',course:.2,length:.4,seed:i+s,d:.03});
    }
  }
  slab(rect(.68,-1),at(6.05),shade);
}

function tavern(part,ctx) {
  const {at,frame,bottom,light,strip,vertex}=ctx;
  const {pts:p,height_m:eave}=part;
  const [a,b,c,d,e,f]=p;
  const ridge=5.16;
  const l=mix(f,a), r=mix(d,c);
  const stone='#7e684c', wall='#a07f5b', roof='#8a6a4c';
  perimeter(p,(u,v,i)=>{
    const face=frame(u,v), {w,panel,ledge}=face;
    const kit=ctx.logs, spec={pitch:light?.29:.27,half:i%2===1};
    const entry=i===3, bays=Math.max(1,Math.floor(w/3.25)), holes=[];
    for(let j=0;j<bays;j++) {
      const x=(j+.5)*w/bays, door=entry&&j===bays-1;
      if (entry&&j===1) continue;
      const r=door?.52:.6;
      holes.push({x0:x-r,x1:x+r,y0:door?.03:kit.fit(.85,spec),y1:kit.fit(1.95,spec),kind:door?'door':'sash',
        shutter:door?0:j<bays/2?-1:1,leaf:.55});
    }
    // Hewn logs in lime, with the ends left long at the turns of the plan.
    kit.wall(face,{...spec,to:eave,foot:bottom-at(0),holes,kind:'hewn',tones:['#a07f5b','#8f7050','#b08c65','#957653'],
      chink:'#d8caae',ext:.12,seed:i*11,set:.03,cut:'#7d5c3e'});
    for(const h of holes)kit.opening(face,h,{lights:[4,4],bar:'#d9c8a6',jamb:'#a98a63',proud:.15});
    if(entry) {
      const x=1.5*w/bays;
      hearth(ctx,face,x);
      for (const [start,end] of [[0,x-1.15],[x+1.15,w]]) {
        ledge(start,end,eave-.11,eave,'#69452c',.27);
      }
    } else if(i===2 || i===5) {
      vertex(u,at(eave),wall);vertex(v,at(eave),wall);
      vertex(i===2?r:l,at(ridge),wall);
      if(!light) for(let j=1;j<=11;j++) {
        const t=j/12, h=eave+(ridge-eave)*t;
        panel(w*.5*t,w*(1-.5*t),h,h+.024,stone,.036);
      }
    } else ledge(0,w,eave-.11,eave,'#69452c',.27);
  });
  // The two eave lines turn at plan corners. Follow each turn with
  // ruled courses so the shingle joints and the roof share the same surface.
  const slope=(a,b,c,d,tint)=>{
    const row=(t,q,color)=>strip(mix(a,c,t),mix(b,d,t),at(eave+(ridge-eave)*t),
      at(eave+(ridge-eave)*q),color,mix(b,d,q),mix(a,c,q));
    // The low eave is at eye level from the court, so each course laps.
    const n=light?10:17, {hash}=ctx.logs;
    for(let k=0;k<n;k++) {
      const joint=(k+.86)/n;
      row(k/n,joint,[tint,'#8a6a4c','#7b5d42','#99775a'][Math.floor(hash(k*3+a[0])*4)]);
      row(joint,(k+1)/n,'#4a3524');
    }
  };
  const hinge=mix(l,r,.21), corner=mix(r,l,.22);
  slope(f,e,l,hinge,roof);
  slope(e,d,hinge,r,'#99775a');
  slope(c,b,r,corner,'#7b5d42');
  slope(b,a,corner,l,'#725640');
}

export function drawLincoln(record,datum,bottom,api) {
  const ctx={...api,bottom,at:y=>datum+y,frame:facadeFrame(datum,api),lit:lampRow(record.id)};
  ctx.logs=logWork(datum,api,ctx.lit);
  if(record.id==='wigwam_1933') wigwam(record.parts[0],ctx);
  else if(record.id==='rutledge_tavern_1933') tavern(record.parts[0],ctx);
}
