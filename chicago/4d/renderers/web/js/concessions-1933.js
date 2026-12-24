// April insurance plans supply the coordinates. See LAGOON.md for the guide
// photographs, the later colour plates and the unresolved parts of each view.
import { ShapeUtils, Vector2 } from 'three';
import { facadeFrame } from './exhibition-facades-1933.js';
import { fountainGarden } from './fair-lighting-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { addIslandRailway } from './island-railway-1933.js';
import { enchantedPlay1933 } from './enchanted-play-1933.js';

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

// Guide p. 102. The inset resolves the pointed counters, two-part i,
// sweeping F and the bright surround. Trace in a 900×268 enlargement,
// removing the fall of the baseline. The two e's share a cutting pattern.
function firestoneSign({xy,w},h,datum,{vertex}) {
  const ink='#231e22',rim='#fff1cb',edge='#614c40';
  const e=[[313,117,317,97,327,84,341,74,350,72,369,100,335,125,343,133,361,135,349,146,334,144,319,134],
    [328,118,331,118,352,101,341,86,334,91,328,101,326,110]];
  const letters=[
    [[54,45,62,28,76,18,98,13,119,15,157,22,178,22,190,16,182,29,167,39,151,41,126,38,118,53,
      115,65,119,77,132,69,151,68,143,81,128,82,122,88,126,109,123,127,116,139,101,146,108,132,
      105,112,94,83,92,65,97,48,106,34,85,33,68,36]],
    [[190,72,204,64,204,135,190,141]],[[190,53,201,44,208,51,197,61]],
    [[251,74,261,66,267,70,267,81,286,71,297,82,285,90,276,86,266,92,266,136,252,144]],
    e,
    [[399,101,425,75,448,88,440,96,426,88,417,98,447,119,419,147,400,133,405,127,420,136,430,125]],
    [[470,89,492,63,492,82,499,81,505,95,493,92,493,145,482,150,478,145,478,93]],
    [[528,113,532,98,542,86,554,78,571,85,586,97,592,111,590,128,581,141,563,152,547,147,535,136],
     [546,93,543,108,545,125,553,138,564,145,574,136,577,121,575,108,568,96,554,86]],
    [[615,89,629,82,629,94,651,83,662,92,663,149,649,156,649,105,644,99,630,106,629,147,615,154]],
    e.map(r=>r.map((v,i)=>v+(i%2?12:382)))
  ];
  function point([x,y],d,tint){vertex(xy((w-22.3)/2+x,d),datum+h-3.59+y,tint)}
  for(const glyph of letters) {
    const rings=glyph.map(r=>Array.from({length:r.length/2},(_,i)=>{
      const x=r[2*i],y=r[2*i+1];
      return new Vector2((x-54)*.0322,(143+.019*x-y)*.0228);
    }));
    const outline=rings.flat();
    for(const tri of ShapeUtils.triangulateShape(rings[0],rings.slice(1))) {
      for(const index of tri)point(outline[index].toArray(),.304,ink);
    }
    for(const [j,ring] of rings.entries()) {
      // Traverse the perimeter counterclockwise and the holes clockwise.
      if(ShapeUtils.isClockWise(ring)===(j===0))ring.reverse();
      const around=i=>ring[(i+ring.length)%ring.length];
      function normal(i) {
        const d=around(i+1).clone().sub(around(i));
        return new Vector2(d.y,-d.x).normalize();
      }
      const surround=ring.map((p,i)=>{
        const bisector=normal(i).add(normal(i-1)).normalize();
        return p.clone().addScaledVector(bisector,.108/Math.max(.59,bisector.dot(normal(i)))).toArray();
      });
      for(let i=0;i<ring.length;i++) {
        const k=(i+1)%ring.length;
        const a=ring[i].toArray(),b=ring[k].toArray(),c=surround[k],d=surround[i];
        for(const [p,q,back,front,tint] of [[a,b,.224,.304,edge],[d,c,.124,.224,rim]]) {
          point(p,back,tint);point(q,back,tint);point(q,front,tint);
          point(p,back,tint);point(q,front,tint);point(p,front,tint);
        }
        for(const p of [a,d,c,a,c,b])point(p,.224,rim);
      }
    }
  }
}

// The north side of the sign faces the garden. The pool itself is in
// lagoon-details.json so the pedestrian route index also knows its outline.
function firestone(parts,datum,bottom,api) {
  const {light,strip}=api;
  const frame=facadeFrame(datum,api);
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
      // The north roof overlaps the sign in plan. Raise the board above
      // the 24 ft wing, as in the garden photograph, leaving the mapped
      // roof and parapet below it. Back the board on the projecting ends.
      const l=(w-24.384)/2,top=h+2.57;
      f.ledge(l,w-l,top-4.15,top,'#a44622',.08);
      strip(f.xy(w-l),f.xy(l),datum+top-4.15,datum+top,'#52453c');
      f.panel(l+.26,w-l-.26,top-3.87,top-.28,'#e7d5b2',.11);
      firestoneSign(f,top,datum,api);
    });
  }
  // Six crowns of spray and the higher twenty-foot central jet.
  const {e,n,spacing}=fountainGarden, steps=light?3:6, jets=light?6:14;
  for (let i=0;i<6;i++) {
    const base=n+(i-2.5)*spacing;
    const tips=ring(e,base,1.58,jets);
    for (const tip of tips) {
      let p=[e,base], y=datum+.18;
      for (let k=1;k<=steps;k++) {
        const t=k/steps, q=mix([e,base],tip,t);
        const high=datum+.2+6.55*t*(1-t);
        strip(p,[p[0]+.02,p[1]+.018],y,high,'#c8ece7',[q[0]+.02,q[1]+.018],q);
        p=q; y=high;
      }
    }
    block(ring(e,base,.13,6),datum+.16,datum+1.73,'#d6f2ef',cream,api);
  }
  block(ring(e,n,.115,8),datum+.17,datum+6.096,'#e3fffa',cream,api);
}

// T-4435. The play pieces the guide (p. 122) names, laid out by
// enchanted-play-1933.js. Painted wood and iron pipe, both reconstructed.
function playPieces(datum,api) {
  const {strip,slab,vertex,light}=api, P=enchantedPlay1933;
  const at=(e,n)=>api.ground?.(e,n)??datum;
  const turn=(e,n,yaw)=>{
    const a=yaw*Math.PI/180, u=[Math.sin(a),Math.cos(a)], v=[Math.cos(a),-Math.sin(a)];
    return (x,y)=>[e+u[0]*x+v[0]*y,n+u[1]*x+v[1]*y];
  };
  // A box: x along the bearing, y across it, from lo to hi over grade y0.
  const box=(f,x0,x1,y0,y1,lo,hi,side,top=side)=>block([f(x0,y0),f(x1,y0),f(x1,y1),f(x0,y1)],lo,hi,side,top,api);
  // Both faces of a sloping panel through four corners [e,n,y].
  const panel=(a,b,c,d,tint)=>{
    for (const [p,q,r] of [[a,b,c],[a,c,d],[c,b,a],[d,c,a]]) for (const t of [p,q,r]) vertex([t[0],t[1]],t[2],tint);
  };
  const pipe='#4f5a5c', paint='#2f6f9f', wood='#a8774a', red2='#c0402e', yellow='#e3b23c';
  // The whirl: a low round deck on a post with four push bars.
  {
    // T-4572: the deck is turned in 20 sides on Light and 28 on Full (it was an octagon on a
    // phone and twelve-sided otherwise), and Light draws the push bars too.
    const {e,n,r}=P.whirl, y=at(e,n), deck=ring(e,n,r,light?20:28);
    block(deck,y+.28,y+.36,red2,'#d9a25a',api);
    block(ring(e,n,.12,light?8:10),y,y+.95,pipe,pipe,api);
    for (let k=0;k<4;k++) {
      const f=turn(e,n,45+90*k);
      box(f,.15,r-.08,-.025,.025,y+.86,y+.91,pipe);
      box(f,r-.13,r-.08,-.025,.025,y+.36,y+.91,pipe);
    }
  }
  // The swings: two splayed legs at each end, a beam, two seats on chains.
  {
    const {e,n,yaw,beam,height}=P.swings, f=turn(e,n,yaw), y=at(e,n);
    for (const x of [-beam/2,beam/2]) for (const s of [-1,1])
      panel([...f(x-.04,s*.75),y],[...f(x+.04,s*.75),y],[...f(x+.04,s*.04),y+height],[...f(x-.04,s*.04),y+height],paint);
    box(f,-beam/2-.1,beam/2+.1,-.05,.05,y+height-.06,y+height+.04,paint);
    for (const x of [-beam/4,beam/4]) {
      box(f,x-.24,x+.24,-.13,.13,y+.42,y+.46,wood);
      if (!light) for (const dx of [-.21,.21]) box(f,x+dx-.01,x+dx+.01,-.01,.01,y+.46,y+height-.06,pipe);
    }
  }
  // The see-saw: an iron trestle and a plank with two hand grips.
  {
    const {e,n,yaw,plank}=P.seesaw, f=turn(e,n,yaw), y=at(e,n);
    for (const s of [-1,1]) panel([...f(-.04,s*.35),y],[...f(.04,s*.35),y],[...f(.04,s*.06),y+.55],[...f(-.04,s*.06),y+.55],pipe);
    box(f,-plank/2,plank/2,-.14,.14,y+.55,y+.6,yellow,wood);
    for (const x of [-plank/2+.45,plank/2-.45]) box(f,x-.02,x+.02,-.12,.12,y+.6,y+.85,pipe);
  }
  // The slide: a ladder at the high end and a chute with low sides.
  {
    const {from,to,height}=P.slide, y=at(...from), y1=at(...to);
    const yaw=Math.atan2(to[0]-from[0],to[1]-from[1])*180/Math.PI;
    const f=turn(...from,yaw), L=Math.hypot(to[0]-from[0],to[1]-from[1]);
    for (const s of [-1,1]) box(f,-.55,-.47,s*.26,s*.26+s*.05,y,y+height+.7,paint);
    if (!light) for (let k=1;k<=5;k++) box(f,-.55,-.47,-.26,.26,y+k*height/6-.02,y+k*height/6+.02,pipe);
    box(f,-.55,0,-.3,.3,y+height-.05,y+height,paint,wood);
    panel([...f(0,-.28),y+height],[...f(L,-.28),y1+.28],[...f(L,.28),y1+.28],[...f(0,.28),y+height],'#c9ced0');
    if (!light) for (const s of [-1,1]) panel([...f(0,s*.28),y+height],[...f(L,s*.28),y1+.28],[...f(L,s*.28),y1+.48],[...f(0,s*.28),y+height+.2],paint);
    for (const x of [L*.55,L-.15]) box(f,x-.04,x+.04,-.25,.25,y1,y+height-(height-.28)*x/L,pipe);
  }
  // The push-wagon, fifteen feet high: four spoked wheels, a bed with a
  // shop under it, and the long handle out in front.
  {
    const {e,n,yaw,length,width,height}=P.wagon, f=turn(e,n,yaw), y=at(e,n);
    const wheel=1.55, bed=height-1.5;
    box(f,-length/2+.4,length/2-.4,-width/2+.35,width/2-.35,y,y+bed-.6,'#e9dcc0','#5b3a26');
    const panes=light?1:2;
    for (let k=0;k<panes;k++) box(f,-length/2+.39,-length/2+.4,-.9+k*1.1,-.1+k*1.1,y+.9,y+2.1,glass);
    box(f,-length/2,length/2,-width/2,width/2,y+bed-.6,y+bed,red2,red2);
    for (const s of [-1,1]) box(f,-length/2,length/2,s*width/2,s*(width/2-.1),y+bed,y+height,red2,'#9c2f22');
    for (const s of [-1,1]) box(f,s*length/2,s*(length/2-.1),-width/2,width/2,y+bed,y+height,red2,'#9c2f22');
    for (const x of [-length/2+.95,length/2-.95]) for (const s of [-1,1]) {
      const c=f(x,s*(width/2+.06)), rim=[];
      const count=light?12:18;   // T-4572: was 8 and 14
      for (let k=0;k<count;k++) {
        const t=k*2*Math.PI/count, u=Math.cos(t)*wheel, w=Math.sin(t)*wheel;
        rim.push(f(x+u,s*(width/2+.06)).map((v,i)=>v),y+wheel+w);
      }
      for (let k=0;k<count;k++) {
        const a=rim[2*k],ay=rim[2*k+1],b=rim[(2*k+2)%(2*count)],by=rim[(2*k+3)%(2*count)];
        const hub=(p,py)=>[...mix(p,c,.09),py+(y+wheel-py)*.09];
        panel([...a,ay],[...b,by],hub(b,by),hub(a,ay),'#2c2c2c');
        if (!light && k%2===0) panel([...c,y+wheel-.04],[...c,y+wheel+.04],[...a,ay+.04],[...a,ay-.04],'#3a3a3a');
      }
      box(f,x-.18,x+.18,s*(width/2),s*(width/2+.14),y+wheel-.18,y+wheel+.18,'#2c2c2c');
    }
    panel([...f(length/2,-.06),y+bed-.3],[...f(length/2,.06),y+bed-.3],[...f(length/2+3.2,.06),y+.25],[...f(length/2+3.2,-.06),y+.25],'#3a3a3a');
    box(f,length/2+3.1,length/2+3.3,-.55,.55,y+.2,y+.32,'#3a3a3a');
  }
  // The chute down the mountain's west flank, on a few trestles.
  {
    const {top,foot,width}=P.chute;
    const yt=at(top[0],top[1])+top[2], yf=at(foot[0],foot[1])+foot[2];
    const yaw=Math.atan2(foot[0]-top[0],foot[1]-top[1])*180/Math.PI;
    const f=turn(top[0],top[1],yaw), L=Math.hypot(foot[0]-top[0],foot[1]-top[1]), hw=width/2;
    panel([...f(0,-hw),yt],[...f(L,-hw),yf],[...f(L,hw),yf],[...f(0,hw),yt],'#c9ced0');
    for (const s of [-1,1]) panel([...f(0,s*hw),yt],[...f(L,s*hw),yf],[...f(L,s*hw),yf+.3],[...f(0,s*hw),yt+.3],'#d68747');
    box(f,L-.06,L+.06,-hw,hw,at(foot[0],foot[1]),yf,pipe);
  }
}

function playground(parts,datum,bottom,api) {
  addIslandRailway(api);
  playPieces(datum,api);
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

// Guide p.128, view across the parade ground toward the pale gable.
// The corner buildings have a second log stage above the main eaves.
function fortRoof(pts,c,scale,cap,low,high,roof,frame,api) {
  const skirt=pts.map(p=>mix(c,p,scale));
  const {strip,slab,light}=api;
  edges(skirt,(a,b)=>{
    const u=cap[skirt.indexOf(a)],v=cap[skirt.indexOf(b)];
    const n=light?1:Math.ceil((high-low)/.19);
    const f=frame(a,b);
    strip(a,b,low-.114,low,'#432f24');
    for(const point of [b,a,c])api.vertex(point,low-.114,'#503825');
    for(let j=0;j<n;j++) {
      const r=j/n,t=(j+1)/n,y=low+(high-low)*r,h=low+(high-low)*t;
      const p=mix(a,u,r),q=mix(b,v,r);
      strip(p,q,y,y+.03,'#412e25');
      strip(p,q,y+.03,h,roof,mix(b,v,t),mix(a,u,t));
    }
    if(!light) {
      const count=Math.max(2,Math.round(f.w/.58));
      for(let j=0;j<count;j++) {
        const x=(j+.5)*f.w/count;
        const p=f.xy(x-.06),q=f.xy(x+.06);
        const u=f.xy(x-.06,-.48),v=f.xy(x+.06,-.48);
        strip(p,q,low-.212,low-.114,'#4d3424');
        strip(u,p,low-.212,low-.114,'#59402e');
        strip(q,v,low-.212,low-.114,'#59402e');
        strip(q,p,low-.212,low-.212,'#543c2a',u,v);
      }
    }
  });
  slab(cap,high,roof);
}

function fort(parts,datum,bottom,api) {
  const {strip,slab,light,vertex}=api;
  const frame=facadeFrame(datum,api);
  const wood='#764e34', oak='#573b2a', mortar='#dfcba9';
  const tone=['#916d4c','#775234','#926345','#805b41','#9e7756'];
  const hearth='#cbb9a4';
  const logWall=(f,from,to,side)=>{
    const {w,panel,ledge}=f;
    const count=Math.max(4,Math.round((to-from)/(light?.41:.245)));
    const dy=(to-from)/count;
    for(let k=0;k<count;k++) {
      const y=from+k*dy,extra=(k+side)%2?.245:.064;
      const tint=tone[(k*3+side)%tone.length];
      if(light)panel(-extra,w+extra,y,y+dy*.79,tint,.054);
      else {
        ledge(-extra,w+extra,y,y+dy*.79,tint,.083,oak);
        // Fill the inner cheeks of the projecting log ends.
        if(extra>.1)for(const x of [-extra,w+extra]) {
          const p=f.xy(x),q=f.xy(x,-.13),r=f.xy(x<0?0:w,-.13);
          strip(x<0?q:p,x<0?p:q,datum+y,datum+y+dy*.79,oak);
          strip(x<0?r:q,x<0?q:r,datum+y,datum+y+dy*.79,wood);
        }
      }
      panel(0,w,y+dy*.79,y+dy-.003,mortar,.04);
    }
  };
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
          const tint=tone[(k*3+i)%tone.length];
          f.panel(left,left+width-.024,0,h-.035*(k%3),tint,.064);
        }
      });
      continue;
    }
    if(i===6) {
      // The little pale outbuilding stands between the blockhouse and
      // the east log range. The guide resolves only its courtyard face.
      const low=datum+2.96,high=datum+h;
      block(pts,bottom,low,hearth,hearth,api);
      const [a,b,d,e]=pts;
      const ridge=[mix(a,b,.5),mix(d,e,.5)];
      edges(pts,(u,v,k)=>{
        if(k%2===0) {
          vertex(u,low,hearth);vertex(v,low,hearth);vertex(ridge[k/2],high,hearth);
        } else strip(u,v,low,high,'#b3a18a',ridge[k===1?0:1],ridge[k===1?1:0]);
        if(k!==2)return;
        const {w,panel,ledge}=frame(u,v),x=w*.39;
        ledge(x-.45,x+.45,0,1.95,'#e2ceac',.07);
        panel(x-.38,x+.38,0,1.86,shadow,.082);
        panel(x-.19,x+.19,2.58,3.07,oak,.074);
        ledge(x-.26,x+.26,2.51,2.58,hearth,.11);
      });
      continue;
    }
    const tower=i<2, eave=tower?4.54:4.22;
    const upper=tower?pts.map(v=>mix(c,v,1.098)):pts;
    block(pts,bottom,datum+eave,wood,wood,api);
    if(tower) {
      block(upper,datum+2.24,datum+eave,oak,wood,api);
      edges(upper,(a,b)=>{
        for(const point of [b,a,c])vertex(point,datum+2.24,oak);
      });
    }
    edges(pts,(a,b,k)=>{
      const f=frame(a,b),w=f.w;
      logWall(f,0,tower?2.24:eave,k);
      if(tower) {
        const g=frame(mix(c,a,1.098),mix(c,b,1.098));
        logWall(g,2.24,eave,k);
        g.ledge(-.12,g.w+.12,2.22,2.36,oak,.14);
        if(k===2)f.ledge(w*.5-.68,w*.5+.68,0,2.1,oak,.105);
        return;
      }
      const bays=Math.max(1,Math.floor(w/2.8));
      for(let j=0;j<2;j++) for(let t=0;t<bays;t++) {
        const x=w*(t+.5)/bays;
        const door=j===0 && bays>1 && (t===0 || (bays>2&&t===bays-1));
        const y=door?.055:.68+2.1*j,top=door?1.91:y+.92;
        f.ledge(x-.49,x+.49,y-.04,top+.08,'#bd9d7e',.114,oak);
        f.panel(x-.4,x+.4,y,top,shadow,.135);
        if(!light) {
          f.ledge(x-.59,x+.59,top+.05,top+.13,wood,.19,oak);
          if(door)continue;
          f.ledge(x-.53,x+.53,y-.075,y,'#b78458',.18,oak);
          for(const sign of [-1,1]) {
            const m=x+sign*.73;
            f.panel(m-.19,m+.19,y-.04,top+.04,oak,.107);
            for(const v of [y+.12,top-.14])f.panel(m-.19,m+.19,v,v+.053,wood,.13);
            f.panel(x+sign*.13-.016,x+sign*.13+.016,y,top,mortar,.15);
          }
          f.panel(x-.4,x+.4,y+.45,y+.49,mortar,.15);
        }
      }
    });
    const cap=pts.map((v,j)=>tower ? mix(c,v,.43) : mix(c,mix(v,pts[3-j],.48),.61));
    const high=datum+(tower?5.61:h);
    fortRoof(pts,c,tower?1.208:1.13,cap,datum+eave,high,p.roof,frame,api);
    if(tower) {
      // The guide shows a second, smaller hipped silhouette.
      const drum=pts.map(v=>mix(c,v,.369));
      block(drum,high,datum+h+.65,wood,wood,api);
      edges(drum,(a,b,k)=>logWall(frame(a,b),5.61,h+.65,k));
      const peak=drum.map(v=>mix(c,v,.14));
      fortRoof(drum,c,1.14,peak,datum+h+.65,datum+h+1.35,p.roof,frame,api);
    } else {
      const [x,n]=c;
      for(let k=0;k<6;k++) {
        const r=k===5?.342:.28;
        const y=datum+h-.122+k*.134;
        block([[x-r,n-r],[x+r,n-r],[x+r,n+r],[x-r,n+r]],y,y+.134,
          k%2?hearth:'#bda88c',oak,api);
      }
    }
  }
  // The 70-foot mast and the fifteen stripes of the replica period flag.
  const e=2295.2,n=-4515.6,top=datum+21.336;
  const foot=ring(e,n,.565,12);
  api.walkEdges(parts[6],[...parts[6].pts,parts[6].pts[0]],[...foot,foot[0]]);
  block(foot,bottom,datum+1.59,wood,wood,api);
  edges(foot,(a,b,k)=>{
    const f=frame(a,b);
    for(let j=0;j<2;j++)f.panel(j*f.w*.5,(j+1)*f.w*.5-.009,.08,1.57,tone[(k+j)%tone.length],.012);
  });
  for(const h of [.13,1.43])block(ring(e,n,.6,12),datum+h,datum+h+.104,oak,oak,api);
  // A dark square with light edging surrounds the mast in the guide.
  // Align its edges to the log buildings and keep the whole lawn walkable.
  const along=frame(parts[2].pts[1],parts[2].pts[0]);
  const yard=(x,z)=>along.xy(x,z).map((v,i)=>v-parts[2].pts[1][i]+[e,n][i]);
  const grass=[yard(-8,-8),yard(-8,8),yard(8,8),yard(8,-8)];
  block(grass,bottom,datum+.105,hearth,'#697442',api);
  api.decks.push({id:'fort_dearborn_1933:lawn',kind:'terrace',noFall:true,pts:grass,y:datum+.105});
  edges(grass,(a,b)=>{
    const m=light?8:28;
    for(let j=0;j<m;j++) {
      const u=mix(a,b,j/m),v=mix(a,b,(j+1)/m);
      block([u,v,mix([e,n],v,.98),mix([e,n],u,.98)],datum+.105,datum+.116,hearth,j%3?hearth:'#bda88c',api);
    }
  });
  const rim=ring(e,n,2.53,light?16:32);
  block(rim,bottom,datum+.112,'#bda88c','#bda88c',api);
  edges(rim,(a,b,j)=>{
    const u=mix([e,n],a,.92),v=mix([e,n],b,.92);
    block([a,b,v,u],datum+.112,datum+.129,hearth,j%2?hearth:'#bda88c',api);
  });
  api.decks.push({id:'fort_dearborn_1933:circle',kind:'terrace',noFall:true,pts:rim,y:datum+.112});
  block(ring(e,n,.123,8),bottom,top,'#ae895d',cream,api);
  if(!light) {
    const base=ring(e+.41,n,.018,4),head=ring(e+.115,n,.018,4);
    edges(base,(a,b,k)=>strip(a,b,datum+1.55,top-.18,oak,head[(k+1)%4],head[k]));
  }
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
