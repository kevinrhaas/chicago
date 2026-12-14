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

// Official Guide p.104 and Official Picture Book (1934), Time and Fortune.
// Sign dimensions follow the proportions of the boards in the photographs.
// Coordinates are in cap heights, with separate advances for narrow letters.
function masthead(f,word,slot,y,light) {
  const fortune=slot%2, gold=slot===3;
  const arc=(x,y,w,h,a,b,n)=>Array.from({length:n+1},(_,i)=>{
    const t=(a+(b-a)*i/n)*Math.PI/180;
    return [x+w*Math.cos(t),y+h*Math.sin(t)];
  });
  const glyphs=fortune ? {
    F:[[[0,0],[0,1],[.59,1]],[[0,.57],[.48,.57]]],
    o:[arc(.94,.461,.357,.43,0,360,16)],
    r:[[[1.46,0],[1.46,.88]],[[1.46,.55],[1.59,.79],[1.85,.92]]],
    t:[[[1.98,.87],[2.39,.87]],[[2.11,1.05],[2.11,.16],[2.18,.05],[2.37,.05]]],
    u:[[[2.54,.9],...arc(2.85,.34,.31,.31,180,360,8)],[[3.16,.9],[3.16,0]]],
    n:[[[3.4,0],[3.4,.9]], [...arc(3.72,.58,.32,.31,180,0,8),[4.04,0]]],
    e:[[[4.28,.49],[4.92,.49],...arc(4.6,.47,.32,.43,15,325,15)]]
  } : {
    T:[[[.02,.87],[.02,.99],[.88,.99],[.88,.87]],[[.45,.99],[.45,.015]],[[.33,.015],[.57,.015]]],
    I:[[[1.32,0],[1.32,1]],[[1.2,1],[1.44,1]],[[1.2,0],[1.44,0]]],
    M:[[[1.77,0],[1.84,1],[2.26,.16],[2.69,1],[2.75,0]],[[1.66,0],[1.88,0]],[[2.64,0],[2.86,0]]],
    E:[[[3.82,.87],[3.82,.99],[3.22,.99],[3.22,.015],[3.82,.015],[3.82,.14]],[[3.22,.535],[3.72,.535]]]
  };
  const size=fortune?1.065:1.075, title=fortune?'Fortune':'TIME';
  const x=(f.w-(fortune?4.92:3.84)*size)/2;
  if(!light) word(f,title,x,y,size,gold?'#f9c867':fortune?'#161f26':'#fffdf2',
    {advance:0,glyphs,radius:.077,depth:.089,inlay:true});
  word(f,title,x,y,size,fortune&&!gold?'#fff1cb':'#211f2c',
    {advance:0,glyphs,radius:fortune ? .042:.047,depth:.135});
  if(!fortune && !light) {
    const line='THE WEEKLY NEWSMAGAZINE', size=.106;
    word(f,line,(f.w-(line.length*1.07-.17)*size)/2,y-.31,size,'#392922',
      {depth:.085,inlay:true,glyphs:{Z:[[[.04,.96],[.84,.96],[.04,.04],[.84,.04]]]}});
  }
}

function magazine(f,slot,h,datum,api) {
  const fortune=slot%2, {w,xy,panel,ledge}=f;
  const y=h-9.6, paper='#fff3d9', edge=slot===3?'#eaaf45':fortune?'#a17f54':'#ae382a';
  // 1933 picture atlas, west TIME/Fortune then lagoon TIME/Fortune.
  const u0=[1.70,2.55,3.40,4.25][slot], width=fortune?5.72:3.72;
  const x=(w-width)/2, low=y+(fortune ? .43:1.78), high=low+(fortune?6.82:5.1);
  panel(0,w,y,h,edge,.008);
  const rim=fortune ? .14:.4;
  panel(rim,w-rim,y+rim,h-rim,shadow,.019);
  panel(rim+.055,w-rim-.055,y+rim+.055,h-rim-.055,paper,.031);
  panel(x-.078,w-x+.078,low-.074,high+.074,edge,.044);
  const corner=(i,j)=>api.vertex(xy(i?w-x:x,.061),datum+(j?high:low),'#ffffff',u0+.75*i,j);
  corner(0,0);corner(1,0);corner(1,1);
  corner(0,0);corner(1,1);corner(0,1);
  ledge(rim,w-rim,high+.09,high+.145,edge,.085);
  if (fortune) {
    panel(.3,w-.3,h-1.89,h-.34,slot===3?'#2b2226':'#395259',.049);
    if(slot===3) panel(.36,w-.36,h-1.83,h-.4,'#edb146',.064);
    panel(.37,w-.37,h-2.08,h-2.01,edge,.045);
  } else {
    panel(.56,w-.56,h-2.48,h-2.44,edge,.051);
    panel(x,w-x,low-.39,low-.36,'#a9927b',.046);
    // Paired leaves in the two ornamental borders.
    if(!api.light) for (const left of [.89,w-.89]) for(let i=0;i<7;i++) {
      const k=low+.06+i*.72;
      panel(left-.02,left+.02,k,k+.56,'#a27d57',.05);
      for (const s of [-1,1]) for(let j=0;j<2;j++) {
        const base=k+.13+j*.21, a=left+s*.032, b=left+s*(.205-j*.045);
        api.strip(xy(a-.036,.052),xy(a+.036,.052),datum+base,datum+base+.16,
          j?edge:'#7f7966',xy(b+.06,.052),xy(b-.06,.052));
      }
    }
  }
  masthead(f,signWriter(datum,api),slot,h-(fortune?1.69:1.91),api.light);
}

// Tall colored-glass lights, each with the same stepping diagonal inserts.
function readingWindow(f,light) {
  const {w,panel,ledge}=f, l=w/2-4.91, r=w-l, dx=(r-l)/17;
  const shades=['#a3cdd0','#d5ded0','#f9e1a9','#c1d7ca','#efe8c8'];
  panel(l-2.54,r+2.54,.12,5.02,'#203637',.041);
  for(let i=0;i<17;i++) {
    const x=l+i*dx;
    for(let j=0;j<4;j++) {
      const y=j ? .98+(j-1)*1.32:.17, h=j?1.32:.67;
      panel(x+.023,x+dx-.023,y+.024,y+h-.025,shades[(i*3+j)%5],.069);
      if(!light) for(let k=0;k<4;k++) {
        const a=x+.035+(.045+k*.225)*dx, b=y+h*(.055+k*.255);
        panel(a,a+.093,b,b+h*.124,k%2?'#966349':'#3d6368',.082);
      }
    }
  }
  ledge(l-.62,r+.62,.57,.81,'#d1d6c9',.46);
  ledge(l-.76,r+.76,.8,.91,cream,.5);
  for(const s of [-1,1]) for(let k=0;k<3;k++) {
    const a=w/2+s*(5.28+1.43*k), b=k===2 ? .16:.34;
    ledge(a-b,a+b,.12,5.01,k===2?cream:'#90acb1',.39-k*.082,'#51727c');
  }
}


function terraceWindows(f,datum,api) {
  const {w,panel,ledge,xy}=f;
  const pitch=2.92, mid=w/2-1.86;
  panel(mid-6.8,mid+6.8,.08,5,'#87562e',.046);
  for(let i=-2;i<=2;i++) {
    const x=mid+pitch*i;
    ledge(x-.88,x+.88,.15,5,'#e4ba54',.15,'#b08b43');
    panel(x-.49,x+.49,.21,4.86,'#e4d39e',.168);
    if(!api.light) for(let j=0;j<6;j++) {
      const y=.34+j*.76;
      panel(x-.42,x+.42,y,y+.685,'#fcf0d2',.178);
      panel(x-.094,x+.094,y+.28,y+.48,'#92a8b1',.19);
    }
    if(i===2) continue;
    const a=x+.89, b=x+pitch-.89;
    panel(a,b,.06,5,'#27262c',.075);
    for(let j=0;j<4;j++) {
      const y=datum+.1+j*1.2;
      api.strip(xy(a+.035,.338),xy(b-.035,.338),y,y+1.159,
        j%2?'#47403a':'#53473e',xy(b-.035,.091),xy(a+.035,.091));
    }
  }
  ledge(mid-6.81,mid+6.81,4.91,5.02,'#715448',.45);
}
// The two pages project at an angle. The murals are indicated by broad
// color fields only. The people and scenes in the photograph are unresolved.
function book(f,frame,datum,api) {
  const {w,xy}=f, mid=w/2;
  const v=[xy(.08,.47),xy(mid,.083),xy(w-.08,.47)];
  block([...v,xy(w-.08),xy(.08)],datum+.4,datum+4.94,cream,cream,api);
  for(const i of [0,1]) {
    const p=frame(v[i],v[i+1]), l=.149, r=p.w-l;
    p.panel(l,r,.58,4.76,i?'#c57351':'#526975',.024);
    if (api.light) continue;
    const tint=i?'#664743':'#bac7ad';
    api.strip(p.xy(l,.04),p.xy(r,.04),datum+.58,datum+(i?2.45:1.98),
      tint,p.xy(r-i*.84,.04),p.xy(l+(1-i)*.84,.04));
    p.panel(l,r,.58,1.04,i?'#aebbae':'#d4b178',.06);
    p.panel(l,r,1.12,1.21,i?cream:'#3c5152',.069);
    // Suggestions of the diagonal bands, dark silhouettes and pale sky.
    const band=(a,b,y,h,shift,tint,d)=>api.strip(p.xy(a,d),p.xy(b,d),
      datum+y,datum+h,tint,p.xy(b+shift,d),p.xy(a+shift,d));
    const unit=r-l;
    for(const t of [.15,.25,.44,.52,.76]) {
      const x=l+t*unit;
      band(x,x+.082*unit,1.24,1.73+t*.72,-.08,i?'#d6b783':'#30464b',.074);
    }
    band(l+unit*.51,l+unit*.72,2.08,3.32,-unit*.13,i?'#483f40':'#bb9e78',.085);
    band(l+.16,l+.25,3.79,4.62,unit*.55,'#ecd8ac',.055);
    band(l+.31,l+.39,3.69,4.52,unit*.55,'#e2c6a5',.055);
    band(l+.05,l+.23,.68,1.97,unit*.78,'#ecdcc4',.088);
  }
}


function diamonds(f,lo,hi,d,datum,api) {
  if(api.light) return;
  const n=Math.round(f.w/.65), w=f.w/n, rows=Math.round((hi-lo)/.96), h=(hi-lo)/rows;
  const point=(x,y,c)=>api.vertex(f.xy(x,d),datum+y,c);
  for(let i=0;i<n;i++) for(let j=0;j<rows;j++) {
    const x=(i+.5)*w, y=lo+(j+.5)*h;
    for(const s of [-1,1]) {
      const c=(i+j)%2===0 && rows>1?(s===1?'#daa858':'#f3cf77'):(s===1?'#49657a':'#819baa');
      point(x,y-s*h*.442,c);
      point(x+s*w*.347,y,c);
      point(x,y+s*h*.442,c);
    }
  }
}

function publishers(parts,datum,bottom,api) {
  const frame=facadeFrame(datum,api), [body,spine,time]=parts;
  const H=body.height_m, h=spine.height_m, top=time.height_m;
  const width=frame(time.pts[2],time.pts[3]).w, canopy=top-9.6;
  const b=body.pts, s=spine.pts;
  block(b,bottom,datum+canopy,'#e6dfcb','#70574c',api);
  block([10,9,8,5,4,3,2,11].map(i=>b[i]),datum+canopy,datum+H,'#ede6d5',body.roof,api);
  for(const [i,j] of [[2,11],[8,5]]) {
    const f=frame(b[i],b[j]);
    f.panel(0,f.w,canopy,H,'#ece2c5',.025);
    diamonds(f,canopy,H,.047,datum,api);
  }
  const roof=[mix(s[0],s[1],.12),mix(s[1],s[0],.13),mix(s[2],s[3],.13),mix(s[3],s[2],.12)];
  block(roof,datum+H,datum+h,'#425c74',spine.roof,api);
  edges(roof,(a,b)=>{
    const f=frame(a,b);
    f.ledge(0,f.w,h-.11,h,'#41566c',.08);
    if(f.w>12) for(let k=-3;k<=3;k++) {
      const x=f.w/2+k*2.17;
      f.ledge(x-.11,x+.11,h-.22,h,'#f4e7c9',.19);
    }
  });
  // Two double-sided signboards, set over the canopies. Each view reads
  // TIME on the left. The April plan gives the roof heights but omits the signs.
  const axis=frame(mix(s[0],s[3],.5),mix(s[1],s[2],.5));
  for (const south of [0,1]) {
    const center=south?axis.w-2.12:2.17;
    const edge=(i,d)=>axis.xy(center+(i-.5)*width,d);
    const pts=[edge(0,.42),edge(1,.42),edge(1,-.42),edge(0,-.42)];
    block(pts,datum+canopy,datum+top,'#a23c2c','#e8bf89',api);
    magazine(frame(pts[0],pts[1]),south,top,datum,api);
    magazine(frame(pts[2],pts[3]),3-south,top,datum,api);
  }
  edges(body.pts,(a,b,j)=>{
    const f=frame(a,b), {w,xy,panel,ledge}=f;
    if(j===3 || j===9) {
      const lagoon=j===3;
      if(lagoon) {
        terraceWindows(f,datum,api);
        book(frame(xy(w-5.54),xy(w)),frame,datum,api);
      } else {
        readingWindow(f,api.light);
        for(const s of [-1,1]) {
          const x=w/2+s*(w/2-1.28);
          panel(x-.96,x+.96,.24,4.86,cream,.075);
          panel(x-.82,x+.82,.36,4.72,'#3c575b',.088);
          panel(x-.82,x+.82,.36,1.15,'#a37c54',.1);
        }
      }
      ledge(0,w,.06,.17,'#86745e',.19);
      ledge(0,w,4.99,H,lagoon?'#ede4d1':'#aec1bf',.24,'#64808b');
      ledge(0,w,H-.09,H,cream,.36);
      diamonds(f,5,6,.259,datum,api);
    } else if(j%2===0 && j!==0 && j!==6) {
      book(f,frame,datum,api);
      diamonds(f,5,6,.056,datum,api);
    } else {
      const end=j===0||j===6;
      panel(0,w,.06,canopy,glass,.065);
      const count=end?10:4;
      for(let k=0;k<count;k++) {
        const l=w*k/count, r=w*(k+1)/count;
        panel(l+.023,r-.023,.12,canopy-.24,k%2?'#263739':'#2d4245',.093);
        panel(l+.023,r-.023,2.31,2.42,glass,.12);
        const corner=end ? k===0||k===count-1 : (j===5||j===11 ? k===0 : k===count-1);
        if(api.light && corner) panel(l,r,.13,canopy-.23,'#ae4935',.14);
        if(!api.light && corner) for(let i=0;i<2;i++) for(let m=0;m<4;m++) {
          const x=l+i*(r-l)/2;
          panel(x,x+(r-l)/2,.13+m*.69,.82+m*.69,(m+i)%2?'#e1d5bb':'#b0412b',.137);
        }
      }
      const d=end?1.58:.86, lip=end ? .88:0;
      ledge(-lip,w+lip,canopy-.18,canopy+(end ? .009:0),'#b0412b',d,'#68473a');
      if(!api.light) for(let x=.042-lip;x<w+lip-.2;x+=.39) panel(x,x+.19,
        canopy-.152,canopy-.024,cream,d+.023);
    }
  });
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

// Fort Dearborn, Guide pp.128–131. The two-storey log buildings have hipped roofs.
function fort(parts,datum,bottom,api) {
  const {strip,slab,light}=api;
  const frame=facadeFrame(datum,api);
  for (const [i,p] of parts.entries()) {
    const pts=p.pts,c=centre(pts),h=p.height_m;
    if (i>=7) {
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
    const tower=i<2;
    const eave=h*(tower ? .68 : .76);
    const wood='#764e34';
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
      const levels=2;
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
    const cap=pts.map(p=>mix(c,p,tower?.48:.57));
    edges(skirt,(a,b)=>strip(a,b,datum+eave,datum+h,p.roof,cap[skirt.indexOf(b)],cap[skirt.indexOf(a)]));
    slab(cap,datum+h,p.roof);
    if (!tower&&!light) {
      const [x,n]=mix(c,pts[0],.32);
      block([[x-.28,n-.3],[x+.28,n-.3],[x+.28,n+.3],[x-.28,n+.3]],
        datum+h-.82,datum+h+.52,'#cbb9a4','#7e6b5b',api);
    }
  }
  // The 70-foot mast and the fifteen stripes of the replica period flag.
  const e=2295.2,n=-4515.6,top=datum+21.336;
  block(ring(e,n,.113,8),bottom,top,'#ae895d',cream,api);
  if (api.flags) return api.flags.fly([e,n],top-.18,4.3,2.25,cream,{sheet:2});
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
  if (api.flags) api.flags.fly(mast,level(13.92),1.3,1.82,blue);
  else strip(mast,xy(mid+1.29,-.49),level(12.1),level(13.92),blue);
}

export function drawConcession(record,datum,bottom,api) {
  const args=[record.parts,datum,bottom,api];
  switch(record.id) {
    case 'heidelberg_1933': return heidelberg(...args);
    case 'time_fortune_1933': return publishers(...args);
    case 'firestone_1933': return firestone(...args);
    case 'enchanted_island': return playground(...args);
    case 'fort_dearborn_1933': return fort(...args);
  }
}
