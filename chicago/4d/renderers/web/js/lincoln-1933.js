// Lincoln Group on the 1933 grounds. Sanborn image 3, Newberry 416716,
// 417270, 417475 and 417580. See LINCOLN.md for the roof and screen interpretations.
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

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

function openings(ctx,f,x,y,door,upper) {
  const r=door ? .54 : .4, lo=door ? .05 : y-(upper ? 1.53 : 1.76);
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

// The 1933 south view shows the outlines of closed arches near the rear.
function blindArch(ctx,f,x,y) {
  const r=.4;
  f.panel(x-r-.06,x+r+.06,y-1.58,y,buff,.058);
  f.panel(x-r,x+r,y-1.53,y,board,.069);
  arch(ctx,f,x,r+.06,y,.23,buff,.058);
  arch(ctx,f,x,r,y,.164,board,.069);
}

function clapboard(ctx,f,lo,high,step) {
  if (!ctx.light) {
    for(let y=lo;y<high-.1;y+=step) {
      f.panel(0,f.w,y,y+.025,'#9c7350',.015);
      f.panel(0,f.w,y+.025,y+.043,'#e0bd90',.016);
    }
  }
}

function wigwam(part,ctx) {
  const {pts:p,height_m:h}=part;
  const {at,strip,slab,peak,bottom,frame,word}=ctx;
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
    f.ledge(-.075,w+.075,top-.145,top,cream,.19,eaves);
    if(side) {
      // Inside of the parapet, visible over the step down to the low roof.
      const mid=mix(u,v);
      strip(i===1?mid:v,i===1?u:mid,at(rear),at(h),buff);
    }
    if(i===3) {
      for (let k=1;k<=6;k++) openings(ctx,f,k*w/7,2.64,false,false);
      continue;
    }
    // Separate doorway and window sequences on the long and short faces.
    for (let k=0;k<(side?6:9);k++) {
      const x=side ? w*(i===1 ? .06+.142*k : .94-.142*k) : w*(.098+.1005*k);
      openings(ctx,f,x,2.54,side?k===1||k===5:k%3===1,false);
      if(!side || k>2) openings(ctx,f,x,5.41,false,true);
      else if (i===2 && k>0) blindArch(ctx,f,x,5.41);
    }
    arch(ctx,f,w/2,side?2.72:3.58,top,1.26,board,.047,true);
    if(i!==1) {
      const size=side ? .43 : .54;
      const face={xy:(x,d)=>f.xy(x,.04+.21*d)};
      word(face,'WIGWAM',w*.5-3.125*size,top+.29,size,shade);
    }
  }

  // Corner boxes, shallow pyramidal caps and slender poles.
  const front=frame(d,c);
  for(const x of [.59,front.w-.59]) {
    const rect=(r)=>[[x-r,0],[x+r,0],[x+r,-1.18],[x-r,-1.18]].map(([k,v])=>front.xy(k,v)).reverse();
    const center=front.xy(x,-.59);
    perimeter(rect(.59),(u,v)=>{
      strip(u,v,at(h-.19),at(h+2.23),buff);
      clapboard(ctx,frame(u,v),h,h+2.21,.155);
    });
    const cap=rect(.78).map(q=>mix(center,q,1.12));
    perimeter(cap,(u,v)=>strip(u,v,at(h+2.16),at(h+2.28),shade));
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
  const ctx={...api,bottom,at:y=>datum+y,frame:facadeFrame(datum,api),word:signWriter(datum,api)};
  if(record.id==='wigwam_1933') wigwam(record.parts[0],ctx);
  else if(record.id==='rutledge_tavern_1933') tavern(record.parts[0],ctx);
}
