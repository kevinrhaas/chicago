// April insurance plans supply the coordinates. See LAGOON.md for the guide
// photographs, the later colour plates and the unresolved parts of each view.
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const cream='#fff0cc', shadow='#342f31', glass='#364c56', red='#b53927';
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const centre=pts=>pts.reduce(([e,n],[x,y])=>[e+x/pts.length,n+y/pts.length],[0,0]);
function edges(pts,visit) {
  const next=i=>pts[(i+1)%pts.length];
  const area=pts.reduce((s,[x,y],i)=>s+x*next(i)[1]-y*next(i)[0],0);
  pts.forEach((p,i)=>area>0 ? visit(p,next(i),i) : visit(next(i),p,i));
}
function block(pts,y,h,wall,top,{strip,slab}) {
  edges(pts,(a,b)=>strip(a,b,y,h,wall));
  slab(pts,h,top);
}
function ring(e,n,r,count) {
  return Array.from({length:count},(_,j)=>{
    const t=j*2*Math.PI/count;
    return [e+r*Math.cos(t),n+r*Math.sin(t)];
  });
}

// Guide p.104. The west reading-room window is a luminous grid between
// deep jambs. Its two cover panels are raised on the set-back upper towers.
function publishers(parts,datum,bottom,api) {
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  for (const [i,p] of parts.entries()) {
    block(p.pts,bottom,datum+p.height_m,i<2?'#dddbc9':'#715048',p.roof,api);
    edges(p.pts,(a,b,j)=>{
      const f=frame(a,b), h=p.height_m, w=f.w;
      f.ledge(0,w,h-.32,h,cream,.21);
      if (i>=2) {
        if (j!==2) return;
        const label=i===2?'TIME':'FORTUNE', size=(w-.45)/(label.length*1.07);
        f.panel(.05,w-.05,6.23,h-.24,red,.035);
        f.panel(.26,w-.26,6.45,h-.42,i===2?'#c6ad8f':'#457478',.05);
        f.panel(.26,w-.26,h-1.96,h-.42,cream,.075);
        f.panel(.26,w-.26,h-2.08,h-1.96,red,.08);
        word(f,label,.29,h-1.19-size/2,size);
        // A dark vignette and a diagonal colour field stand in for the
        // illustrated covers. No guessed cover subject or publication date.
        if (!api.light) for (let k=0;k<16;k++) {
          const t=(k+.5)/16;
          const x=w*(.15+t*.7);
          const d=i===2?Math.sqrt(1-(t*2-1)**2):t;
          f.panel(x-.115,x+.115,7.3-d*.8,7.5+2.85*d,i===2?'#79645b':'#293c55',.09);
        }
      } else if (!i && w>12) {
        const l=w*.23,r=w*.77;
        f.panel(0,w,.25,4.8,glass,.06);
        f.ledge(0,w,4.74,5.13,'#6a8790',.48);
        for (const x of [.05,.13,.19,.81,.87,.95]) f.ledge(x*w-.18,x*w+.18,.18,4.77,cream,.26);
        const cols=api.light?9:18;
        for (let k=0;k<cols;k++) for (let t=0;t<5;t++) {
          const tint=['#b9dbca','#e8bc72','#fff4cd','#90bac5'][(k*7+t*t)%4];
          f.panel(l+(r-l)*k/cols+.05,l+(r-l)*(k+1)/cols-.05,.52+t*.82,1.28+t*.82,tint,.12);
        }
        f.ledge(l-.24,r+.24,.23,.49,cream,.37);
      }
    });
  }
}

// The north side of the sign faces the garden. The pool itself is in
// lagoon-details.json so the pedestrian route index also knows its outline.
function firestone(parts,datum,bottom,api) {
  const {light,strip}=api;
  const frame=facadeFrame(datum,api),word=signWriter(datum,api);
  for (const [i,p] of parts.entries()) {
    const h=p.height_m;
    block(p.pts,bottom,datum+h,i<3?'#366184':cream,p.roof,api);
    edges(p.pts,(a,b,j)=>{
      const f=frame(a,b),w=f.w;
      f.ledge(0,w,h-.31,h,cream,.2);
      if (w<3) return;
      f.panel(0,w,.18,3.3,glass,.055);
      const bays=Math.max(1,Math.round(w/3.45));
      for(let k=0;k<bays;k++) f.ledge(w*k/bays,w*k/bays+.22,.12,3.4,cream,.14);
      f.ledge(0,w,3.27,3.55,cream,.65);
      if (i!==2 || j!==0) return;
      const l=(w-24.384)/2;
      f.ledge(l,w-l,h-4.15,h,'#a44622',.08);
      f.panel(l+.26,w-l-.26,h-3.87,h-.28,shadow,.11);
      word({xy:(x,d)=>f.xy(x,d+.12)},'FIRESTONE',l+.73,h-3.25,2.39,cream);
    });
  }
  // Six crowns of spray and the higher twenty-foot central jet.
  const e=1991.285, n=-3696.26, steps=light?3:6, jets=light?6:14;
  for (let i=0;i<6;i++) {
    const base=n+(i-2.5)*4.64;
    const tips=ring(e,base,1.58,jets);
    for (const tip of tips) {
      let p=[e,base], y=datum+.18;
      for (let k=1;k<=steps;k++) {
        const t=k/steps, q=mix([e,base],tip,t);
        const high=datum+.2+6.55*t*(1-t);
        strip(p,[p[0]+.054,p[1]+.043],y,high,'#c8ece7',[q[0]+.054,q[1]+.043],q);
        p=q; y=high;
      }
    }
    block(ring(e,base,.13,6),datum+.16,datum+1.73,'#d6f2ef',cream,api);
  }
  block(ring(e,n,.115,8),datum+.17,datum+6.096,'#e3fffa',cream,api);
}

function playground(parts,datum,bottom,api) {
  const {strip,slab,peak,light}=api, frame=facadeFrame(datum,api);
  for (const [i,p] of parts.entries()) {
    const h=p.height_m;
    if (i===5) {
      // The guide shows a craggy mountain ending in a castle. Fit separate
      // facets and small towers inside the circular footprint and summit.
      const c=centre(p.pts);
      let row=p.pts,y=bottom;
      for (let j=1;j<=4;j++) {
        const next=row.map((a,k)=>mix(a,c,.10+.04*j+.15*((k+j)%3)));
        const level=datum+j*h*.188;
        edges(row,(a,b,k)=>{
          const ends=[next[row.indexOf(b)],next[row.indexOf(a)]];
          strip(a,b,y,level,['#a14330','#c35833','#d68747','#98482b'][(j+k)%4],...ends);
        });
        row=next; y=level;
      }
      slab(row,y,'#bc743f');
      for (const [dx,dn,r,t] of [[0,0,1.19,1],[-1.2,-.8,.58,.93],[1.3,.6,.47,.91]]) {
        const top=ring(c[0]+dx,c[1]+dn,r,8);
        block(top,y,datum+h*t-.95,cream,cream,api);
        peak(top,datum+h*t-.95,centre(top),datum+h*t,red);
      }
      continue;
    }
    if (i===6) {
      const c=centre(p.pts);
      block(p.pts,bottom,datum+2.7,'#cc5530',red,api);
      edges(p.pts,(a,b,j)=>peak([a,b],datum+2.7,c,datum+h,j%2?red:cream));
      continue;
    }
    if (i<7) { api.draw({...p,roof:'#eab44d'},datum,bottom); continue; }
    block(p.pts,bottom,datum+h,i%2?'#b84e35':'#275783','#eeb644',api);
    edges(p.pts,(a,b)=>{
      const f=frame(a,b);
      if (f.w<7) return;
      f.panel(.26,f.w-.26,.66,3.2,glass,.06);
      const count=Math.round(f.w/(light?1:.56));
      for (let k=0;k<count;k++) {
        const x=f.w*k/count,z=f.w*(k+1)/count, tint=k%2?cream:red;
        const inner=f.xy(x),outer=f.xy(x,.85),end=f.xy(z,.85);
        strip(outer,end,datum+2.92,datum+3.54,tint,f.xy(z),inner);
        f.panel(x,z,2.72,2.94,tint,.85);
        if(k%4===0) f.panel(x,x+.12,.48,2.94,cream,.09);
      }
      f.ledge(0,f.w,h-.26,h,'#f6c455',.23);
    });
  }
}

// The fair's Historical Group, guide pp.128–132. Its two-storey log buildings
// have hipped roofs. The small Lincoln Group replicas have low pitched roofs.
function historical(parts,datum,bottom,api,cabins) {
  const {strip,slab,light}=api;
  const frame=facadeFrame(datum,api);
  for (const [i,p] of parts.entries()) {
    const pts=p.pts,c=centre(pts),h=p.height_m;
    if (!cabins && i>=7) {
      block(pts,bottom,datum+h,'#694831','#bd9067',api);
      edges(pts,(a,b)=>{
        const f=frame(a,b);
        if (f.w<1) return;
        const count=Math.ceil(f.w/(light?.52:.24));
        const width=f.w/count;
        for (let k=0;k<count;k++) {
          const left=k*width;
          const wood=['#a17957','#896043','#926545','#ac7955'][(k*3+i)%4];
          f.panel(left,left+width-.024,0,h-.035*(k%3),wood,.055);
        }
      });
      continue;
    }
    const tower=!cabins && i<2;
    const eave=h*(tower?.68:cabins?.69:.76);
    const wood=cabins?'#875531':'#764e34';
    block(pts,bottom,datum+eave,wood,wood,api);
    edges(pts,(a,b)=>{
      const f=frame(a,b),w=f.w;
      const courses=Math.max(5,Math.round(eave/(light?.44:.245)));
      for(let k=0;k<courses;k++) {
        const y=eave*k/courses, dy=eave/courses;
        const extra=k%2===0?.15:.04;
        f.panel(-extra,w+extra,y,y+dy*.82,k%3===0?'#a4764f':'#95613d',.045);
        f.panel(0,w,y+dy*.82,y+dy-.006,'#d4b793',.055);
      }
      const levels=cabins?1:2;
      const bays=Math.max(1,Math.floor(w/2.8));
      for(let j=0;j<levels;j++) for(let k=0;k<bays;k++) {
        const x=w*(k+.5)/bays;
        const door=j===0 && k===0 && bays>1;
        const y=door?.06:.69+eave*j/levels,top=door?1.91:y+.92;
        f.panel(x-.49,x+.49,y-.04,top+.08,'#d0a172',.08);
        f.panel(x-.4,x+.4,y,top,shadow,.1);
        if (!door&&!light) {
          f.panel(x-.02,x+.02,y,top,cream,.12);
          f.panel(x-.4,x+.4,y+.45,y+.49,cream,.12);
        }
      }
    });
    const skirt=pts.map(p=>mix(c,p,1.085));
    if (cabins) {
      // A continuous ridge rather than the later pyramidal pavilions.
      const short=Math.hypot(...pts[0].map((x,j)=>x-pts[1][j])) <
                  Math.hypot(...pts[1].map((x,j)=>x-pts[2][j])) ? 0 : 1;
      const ridge=[0,2].map(k=>mix(skirt[short+k],skirt[(short+k+1)%4],.5));
      edges(skirt,(a,b,k)=>{
        const slope=(k+4-short)%4;
        if (slope%2) {
          const near=((skirt.indexOf(a)+4-short)%4)<2?0:1;
          strip(a,b,datum+eave,datum+h,p.roof,ridge[1-near],ridge[near]);
        } else {
          api.vertex(a,datum+eave,wood); api.vertex(b,datum+eave,wood);
          api.vertex(ridge[slope/2],datum+h,wood);
        }
      });
      continue;
    }
    const cap=pts.map(p=>mix(c,p,tower?.48:.57));
    edges(skirt,(a,b)=>strip(a,b,datum+eave,datum+h,p.roof,cap[skirt.indexOf(b)],cap[skirt.indexOf(a)]));
    slab(cap,datum+h,p.roof);
    if (!tower&&!light) {
      const [x,n]=mix(c,pts[0],.32);
      block([[x-.28,n-.3],[x+.28,n-.3],[x+.28,n+.3],[x-.28,n+.3]],
        datum+h-.82,datum+h+.52,'#cbb9a4','#7e6b5b',api);
    }
  }
  if (cabins) return;
  // The 70-foot mast and the fifteen stripes of the replica period flag.
  const e=2295.2,n=-4515.6,top=datum+21.336;
  block(ring(e,n,.113,8),bottom,top,'#ae895d',cream,api);
  const segments=light?4:12;
  for(let i=0;i<segments;i++) {
    const xy=t=>[e+t*4.3,n+.27*Math.sin(8*t)];
    const a=i/segments,b=(i+1)/segments;
    for(let j=0;j<15;j++) {
      const tint=i<segments*.4&&j<8?'#284769':j%2?cream:'#b14739';
      const y=top-.18-j*.15;
      strip(xy(a),xy(b),y-.15,y,tint);
      strip(xy(b),xy(a),y-.15,y,tint);
    }
  }
  if (!light) for (let i=0;i<5;i++) for (let j=0;j<3;j++) {
    const t=.041+i*.077, x=e+t*4.3, z=n+.27*Math.sin(8*t);
    const y=top-.38-j*.39;
    for (const side of [-1,1]) {
      const star=Array.from({length:10},(_,k)=>{
        const angle=k*Math.PI/5,r=k%2===0?.108:.047;
        return [[x+Math.sin(angle)*r,z+side*.065],y+Math.cos(angle)*r];
      });
      for (let k=0;k<10;k++) {
        api.vertex([x,z+side*.065],y,cream);
        api.vertex(...star[side===1?k:(k+1)%10],cream);
        api.vertex(...star[side===1?(k+1)%10:k],cream);
      }
    }
  }
}

// Official View Book, leaf 24. The high silhouette belongs to the entrance,
// not the long dining rooms. Keep it inside the inset of the west elevation.
function heidelberg([part],datum,bottom,api) {
  const {strip,vertex,peak,light}=api, frame=facadeFrame(datum,api);
  const {pts:p,wall,roof}=part, eave=3.66, ridge=part.height_m;
  const blue='#36555f', slate='#444547', tile='#a74831', gold='#cd973b';
  const level=h=>datum+h;
  const arch=(f,x,r,y,sill)=>{
    f.panel(x-r,x+r,sill,y,shadow,.076);
    const steps=light?8:16;
    for(let i=0;i<steps;i++) {
      const point=(k,d,out)=>[f.xy(x+d*Math.cos(Math.PI*k/steps),out),
        level(y+d*Math.sin(Math.PI*k/steps))];
      const a=point(i,r,.076), b=point(i+1,r,.076);
      vertex(f.xy(x,.076),level(y),shadow);vertex(...a,shadow);vertex(...b,shadow);
      const c=point(i,r+.26,.076), d=point(i+1,r+.26,.076);
      const col=i%2?roof:tile;
      vertex(...a,col);vertex(...c,col);vertex(...b,col);
      vertex(...b,col);vertex(...c,col);vertex(...d,col);
    }
    for (const dx of [-r-.26,r]) f.ledge(x+dx,x+dx+.26,sill,y,tile,.14);
  };
  // The long roof follows the terrace. Cross roofs cover the two returns.
  block(p,bottom,level(eave),wall,roof,api);
  const hip=(quad,h)=>{
    const [a,b,c,d]=quad, l=mix(mix(a,d,.5),mix(b,c,.5),.13);
    const r=mix(mix(a,d,.5),mix(b,c,.5),.87);
    strip(a,b,level(eave),level(h),tile,r,l);
    strip(c,d,level(eave),level(h),roof,l,r);
    for (const [u,v,w] of [[b,c,r],[d,a,l]]) {
      vertex(u,level(eave),tile);vertex(v,level(eave),tile);vertex(w,level(h),tile);
    }
  };
  hip([p[1],p[2],mix(p[3],p[2],.34),mix(p[0],p[1],.34)],ridge);
  hip([p[0],mix(p[0],p[1],.71),mix(p[6],p[1],.39),p[7]],ridge-.72);
  hip([p[4],mix(p[5],p[2],.4),mix(p[3],p[2],.71),p[3]],ridge-.72);
  edges(p,(a,b,j)=>{
    const f=frame(a,b);
    if(j===5) return;
    f.ledge(0,f.w,eave-.24,eave,slate,.24);
    f.panel(0,f.w,.05,.43,'#a48a68',.07);
    const n=Math.round(f.w/(j===1?3.1:4.5));
    for(let k=0;k<n;k++) {
      const x=(k+.5)*f.w/n;
      if (j===3 || j===6) arch(f,x,1,2,.27);
      else {
        f.panel(x-.87,x+.87,.72,2.85,glass,.06);
        f.panel(x-.05,x+.05,.72,2.85,cream,.08);
        if (!light) f.ledge(x-1,x+1,.6,.76,cream,.15);
      }
    }
  });
  const f=frame(p[6],p[5]), {w,xy}=f, mid=w*.54;
  const rect=(x1,x2,d)=>[xy(x1),xy(x2),xy(x2,-d),xy(x1,-d)];
  block(rect(0,w,4.2),level(eave),level(8.6),wall,cream,api);
  arch(f,mid,2.22,3.75,0);
  // Surface relief only. Visitors stop at the mapped wall.
  for (const s of [-1,1]) {
    const x=mid+s*1.93;
    f.panel(x-.19,x+.19,.04,3.69,'#633e32',.106);
    for (const y of [1.1,2.9]) f.panel(x-.19,x+.19,y,y+.092,slate,.134);
  }
  for (let i=0;i<5;i++) {
    const w=.42-i*.058;
    f.panel(mid-w,mid+w,7.21-i*.205,7.43-i*.205,i%2?gold:blue,.093);
  }
  for(let i=0;i<4;i++) block(rect(4.4+i*1.3,5.15+i*1.3,1),level(8.6),level(9.19),wall,cream,api);
  for(const [x,size,h] of [[2.2,4.4,10.3],[w-1.7,3.4,8.92]]) {
    const tower=rect(x-size/2,x+size/2,size), c=centre(tower);
    block(tower,level(eave),level(h),wall,cream,api);
    f.ledge(x-size/2,x+size/2,h-.34,h,cream,.17);
    if (x>mid) {
      peak(tower,level(h),c,level(h+3.4),slate);
      f.panel(x-.6,x+.6,7.6,8.25,blue,.08);
      continue;
    }
    peak(tower,level(h),c,level(12.12),tile);
    block(ring(...c,1.27,8),level(h+.52),level(12.43),blue,slate,api);
    block(ring(...c,1.57,8),level(12.43),level(12.66),tile,roof,api);
    for(const q of ring(...c,1.03,8)) block(ring(...q,.12,4),level(12.66),level(14.04),roof,tile,api);
    block(ring(...c,1.55,8),level(13.93),level(14.2),tile,slate,api);
    peak(ring(...c,1.55,8),level(14.2),c,level(15.88),slate);
    block(ring(...c,.09,6),level(15.41),level(16.32),slate,gold,api);
    // The dark porch under the cupola and the contrasting clock face.
    f.panel(x-1.15,x+1.15,.1,3.25,glass,.08);
    for (const t of [-.88,0,.88]) f.ledge(x+t-.07,x+t+.07,.1,3.25,cream,.11);
    f.ledge(x-1.47,x+1.47,3.18,3.38,roof,.37);
    f.ledge(x-size/2,x+size/2,5.91,6.07,blue,.12);
    for (let k=0;k<24;k++) {
      const pos=i=>[f.xy(x+1.08*Math.cos(i*Math.PI/12),.062),
        level(7.6+1.08*Math.sin(i*Math.PI/12))];
      vertex(f.xy(x,.062),level(7.6),cream);vertex(...pos(k),cream);vertex(...pos(k+1),cream);
    }
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      const q=x+.84*Math.cos(a),v=7.6+.84*Math.sin(a);
      f.panel(q-.105,q+.105,v-.105,v+.105,blue,.082);
    }
    f.panel(x-.06,x+.06,7.24,8.22,gold,.091);
    f.panel(x-.49,x+.06,7.54,7.67,roof,.12);
    for(const s of [-1,1]) f.panel(x+1.45*s-.25,x+1.45*s+.25,8.92,9.8,blue,.07);
  }
  const mast=xy(mid,-.68);
  block(ring(...mast,.065,6),level(8.6),level(14.1),slate,gold,api);
  strip(mast,xy(mid+1.29,-.49),level(12.1),level(13.92),blue);
}

export function drawConcession(record,datum,bottom,api) {
  const args=[record.parts,datum,bottom,api];
  switch(record.id) {
    case 'heidelberg_1933': return heidelberg(...args);
    case 'time_fortune_1933': return publishers(...args);
    case 'firestone_1933': return firestone(...args);
    case 'enchanted_island': return playground(...args);
    case 'fort_dearborn_1933': return historical(...args,false);
    case 'lincoln_group_cabins': return historical(...args,true);
  }
}
