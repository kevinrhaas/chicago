// Lincoln Group on the 1933 grounds. Sanborn image 3, Newberry 416716,
// 415272, 417475 and 417580. See LINCOLN.md for the roof and screen interpretations.
import { facadeFrame } from './exhibition-facades-1933.js';

const mix = (a,b,t=.5) => a.map((x,i)=>x+(b[i]-x)*t);
const cream='#f1dfb9', shade='#46372c', dark='#282d2d', eaves='#755538';
const buff='#c7986a', board='#cfa67a';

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
  panel(x-r-.07,x+r+.07,lo-.045,y,cream,.075);
  panel(x-r,x+r,lo,y,door?'#d8bf95':dark,.09);
  if(curved) {
    arch(ctx,f,x,r+.07,y,.23,cream,.075);
    arch(ctx,f,x,r,y,.164,dark,.09);
  } else panel(x-r-.065,x+r+.065,y,y+.067,cream,.075);
  if(door) {
    panel(x-r,x+r,y-.09,y,dark,.11);
    const step=(y-lo-.09)/4;
    for(let j=0;j<4;j++) {
      const h=lo+j*step;
      panel(x-r+.065,x+r-.065,h+.07,h+step-.02,eaves,.11);
      panel(x-r+.085,x+r-.085,h+.071,h+step-.042,cream,.127);
    }
  } else {
    for(const t of [1/2,...(ctx.light?[]:[.25,.75])]) {
      const h=lo+(y-lo)*t;
      panel(x-r,x+r,h-.023,h+.023,cream,.118);
    }
    panel(x-.018,x+.018,lo,curved?y+.155:y,cream,.132);
  }
  if (!ctx.light) ledge(x-r-.088,x+r+.088,lo-.06,lo+.012,eaves,.155);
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

function clapboard(ctx,f,lo,high,step) {
  if (!ctx.light) {
    for(let y=lo;y<high-.1;y+=step) {
      f.panel(0,f.w,y,y+.025,'#9c7350',.015);
      f.panel(0,f.w,y+.025,y+.043,'#e0bd90',.016);
    }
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
    perimeter(base,(a,b,j)=>strip(a,b,at(y),at(z),i===5?'#9f8a6d':'#d6c4a4',end[j],end[(j+1)%4]));
    if(!light&&i<4) for(let h=y+.18;h<z-.05;h+=.23) {
      const r=w+(u-w)*(h-y)/(z-y);
      f.panel(x-r,x+r,h,h+.022,'#ab9876',.19);
      for (let j=-r+.23+.19*Math.sin(h*18);j<r-.09;j+=.47) {
        f.panel(x+j-.014,x+j+.014,h-.21,h,'#b8a382',.19);
      }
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
  const stone='#7e684c', wall='#9e754b', roof='#a36236';
  perimeter(p,(u,v,i)=>{
    const face=frame(u,v), {w,panel,ledge}=face;
    strip(u,v,bottom,at(eave),stone);
    const rows=light?7:11;
    for(let j=0;j<rows;j++) {
      const y=j*eave/rows;
      const edge=j%2?.028:.1;
      panel(-edge,w+edge,y,y+eave/rows-.021,j%3===1?'#b08551':wall,.036);
      panel(0,w,y+eave/rows-.02,y+eave/rows,'#d2bc94',.035);
    }
    const entry=i===3;
    const bays=Math.max(1,Math.floor(w/3.25));
    for(let j=0;j<bays;j++) {
      const x=(j+.5)*w/bays;
      const door=entry&&j===bays-1;
      if (entry&&j===1) continue;
      const y=door ? .05 : .88;
      panel(x-.8,x+.8,y-.06,2.13,'#543825',.075);
      panel(x-.71,x+.71,y,2.04,dark,.088);
      ledge(x-.85,x+.85,2.07,2.19,'#8a5f38',.14);
      if(door) {
        for(let k=0;k<7;k++) {
          const x0=x-.69+.2*k;
          panel(x0,x0+.187,.06,2.04,k%2 ? '#6c4125' : '#794d29',.109);
        }
        panel(x+.43,x+.54,1.01,1.08,cream,.122);
        continue;
      }
      const count=light?2:4;
      for(let k=1;k<count;k++) {
        const atX=x-.71+k*1.42/count, atY=y+k*(2.04-y)/count;
        panel(atX-.019,atX+.019,y,2.04,'#c29b6e',.1);
        panel(x-.71,x+.71,atY-.018,atY+.018,'#c29b6e',.105);
      }
    }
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
    if (light) return row(0,1,tint);
    for(let k=0;k<15;k++) {
      const joint=(k+.91)/15;
      row(k/15,joint,tint);
      row(joint,(k+1)/15,'#804a2b');
    }
  };
  const hinge=mix(l,r,.21), corner=mix(r,l,.22);
  slope(f,e,l,hinge,roof);
  slope(e,d,hinge,r,'#ac6a39');
  slope(c,b,r,corner,'#88532e');
  slope(b,a,corner,l,'#945734');
}

export function drawLincoln(record,datum,bottom,api) {
  const ctx={...api,bottom,at:y=>datum+y,frame:facadeFrame(datum,api)};
  if(record.id==='wigwam_1933') wigwam(record.parts[0],ctx);
  else if(record.id==='rutledge_tavern_1933') tavern(record.parts[0],ctx);
}
