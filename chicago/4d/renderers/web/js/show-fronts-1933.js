// The three shows south of Carter follow the order in the street photograph.
// Sanborn labels this block proposed. See MIDWAY.md for the limitations.
import { ShapeUtils, Vector2 } from 'three';
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const dark='#252329', cream='#fff2d6', blue='#2f4656', red='#9a392e', gold='#e3ae50';

// The street plate shows dark openings with lit side returns. Cut the
// wall behind each sign, ending the recess at a closed, shaded back.
// Keep the original building line as the walking limit.
export function showEntrance(f,datum,bottom,api,top,wall,left,right,head,depth,lining) {
  const {strip,slab,vertex,light}=api;
  const {w,xy,panel}=f;
  strip(xy(0),xy(left),bottom,datum+top,wall);
  strip(xy(right),xy(w),bottom,datum+top,wall);
  panel(left,right,head,top,wall,0);
  const sill=.052;
  const frontLeft=xy(left),frontRight=xy(right),backLeft=xy(left,-depth),backRight=xy(right,-depth);
  strip(frontLeft,frontRight,bottom,datum+sill,'#554e45');
  slab([frontLeft,frontRight,backRight,backLeft],datum+sill,'#736860');
  for(const q of [backLeft,backRight,frontRight,backLeft,frontRight,frontLeft]) {
    vertex(q,datum+head,'#36323a');
  }
  for(const [a,b,tint] of [[0,.3,lining],[.3,1,'#474042']]) {
    strip(xy(left,-a*depth),xy(left,-b*depth),datum+sill,datum+head,tint);
    strip(xy(right,-b*depth),xy(right,-a*depth),datum+sill,datum+head,tint);
  }
  panel(left,right,sill,head,'#15141a',-depth);
  // Subtle changes in the shadow. The photo cannot resolve the joinery.
  const bays=Math.round((right-left)/.93), pitch=(right-left)/bays;
  const back=facadeFrame(datum,api)(backLeft,backRight);
  for(let j=0;j<bays;j++) {
    const a=j*pitch;
    back.panel(a+.014,a+pitch-.014,.22,head-.08,j%2?'#22212a':'#25252a',.016);
    if(!light)back.ledge(a+.01,a+pitch-.01,.081,.21,'#3c3432',.041);
  }
}

// T-4436: the back and side walls of a Midway show, which the street photographs never
// show and which were built as cheaply as the fronts were built dear: board walls on a
// light timber frame, battened at the joints, with a girt at the plate, a stage or exit
// door, louvred vents high under the roof and, on a wall long and tall enough, a raking
// brace. `f` is a facadeFrame on the wall (outward is +out); `top` its height over datum;
// `door` the door's centre along it (or null) and `vents` how many vents. Reconstructed:
// the arrangement follows ordinary show and exposition carpentry (LIBERTIES).
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
// T-4624: `paint` paints the wall as the Koss panorama prints the Midway's sheds beside the
// drive (x 17,700-18,250): pale toward the drive, a middle tone at the ends, flat, with small
// square windows and a thin projecting eave. `windows` are their centres along the wall.
// `leanTo` [from,to] is a dressing-room shed against it; `goods` where crates and cans stand.
// The windows' number, the shed and the goods are reconstructed (LIBERTIES).
export function dressBack(f,datum,api,top,wall,{door=null,vents=0,brace=true,paint=null,windows=[],leanTo=null,goods=null,bottom=null}={}) {
  const {vertex,light}=api;
  const {w,xy,panel,ledge}=f;
  if(w<2.5||top<2.2) return;
  if(paint) {
    wall=paint;
    api.strip(xy(0,.012),xy(w,.012),bottom??datum,datum+top,paint);
    panel(0,w,0,.85,shade(paint,.62),.02);
    ledge(0,w,top-.04,top+.1,'#5c5a53',.42);
  }
  const batten=shade(wall,.82),girt=shade(wall,.74);
  // Battens over the board joints; a girt along the plate and one at door height.
  const pitch=light?2.4:1.2;
  for(let x=pitch/2;x<w-.1;x+=pitch) {
    if(door!=null && Math.abs(x-door)<1.15) continue;
    panel(x-.045,x+.045,.05,top-.32,batten,.03);
  }
  ledge(0,w,top-.32,top-.12,girt,.07);
  if(!light) ledge(0,w,2.62,2.72,girt,.05);
  // One raking brace in an end bay of a long, tall wall: the frame's own bracing,
  // nailed on outside where the boards are thin.
  if(brace && !light && w>9 && top>3.6) {
    const x0=1.4,x1=Math.min(w-1.4,x0+(top-.6)*.9),lo=.25,hi=top-.45,t=.16,o=.055;
    const strip=api.strip;
    strip(xy(x0,o),xy(x0+t,o),datum+lo,datum+hi,batten,xy(x1+t,o),xy(x1,o));
  }
  if(door!=null) {
    // A pair of painted board doors in the period door slot of the shared atlas,
    // framed by casings, with a drip hood over them and a step below.
    const l=door-.82,r=door+.82,h=2.3,d=.025;
    for(const [q,u,v] of [[xy(l,d),113,0],[xy(r,d),222,0],[xy(r,d),222,1],[xy(l,d),113,0],[xy(r,d),222,1],[xy(l,d),113,1]])
      vertex(q,datum+(v?h:.02),'#6b5a48',u/256,v);
    for(const [a,b] of [[l-.12,l],[r,r+.12]]) ledge(a,b,0,h+.1,girt,.06);
    ledge(l-.12,r+.12,h,h+.12,girt,.06);
    ledge(l-.35,r+.35,h+.22,h+.32,shade(wall,.6),.55);
    ledge(l-.25,r+.25,0,.17,'#8e877a',.6);
  }
  for(const x of windows) {
    const lo=1.5,hi=2.42,r=.46;
    panel(x-r,x+r,lo,hi,'#33424a',.036);
    for(const e of [x-r-.07,x+r]) ledge(e,e+.07,lo-.05,hi+.07,girt,.07);
    ledge(x-r-.13,x+r+.13,lo-.1,lo,girt,.13);
    ledge(x-r-.07,x+r+.07,hi,hi+.08,girt,.08);
    panel(x-.022,x+.022,lo,hi,'#cfc7b2',.045);
    if(!light) for(const y of [lo+.3,lo+.61]) panel(x-r,x+r,y,y+.035,'#cfc7b2',.045);
  }
  if(leanTo) {
    const [a,b]=leanTo,d=1.5,g=facadeFrame(datum,api),lo=2.25,hi=2.85,tone=shade(wall,.93),base=bottom??datum;
    const p=xy(a,d),q=xy(b,d);
    api.strip(p,q,base,datum+lo,tone);
    for(const [u,v] of [[xy(a),p],[q,xy(b)]]) {
      api.strip(u,v,base,datum+lo,tone);
      for(const [m,y] of [[u,lo],[v,lo],[u===q?v:u,hi]]) vertex(m,datum+y,tone);
    }
    api.strip(xy(a-.12,d+.18),xy(b+.12,d+.18),datum+lo-.05,datum+hi,'#6b675d',xy(b+.12),xy(a-.12));
    const front=g(p,q),L=front.w;
    front.panel(0,L,0,.85,shade(paint??wall,.62),.01);
    front.panel(.3,1.2,.06,2.02,shade(wall,.5),.02);
    front.ledge(.24,1.26,2.02,2.1,girt,.06);
    front.ledge(.2,1.3,0,.12,'#8e877a',.45);
    for(let x=2;x<L-.5;x+=1.6) {
      front.panel(x-.38,x+.38,1.25,1.95,'#33424a',.02);
      front.panel(x-.02,x+.02,1.25,1.95,'#cfc7b2',.03);
      front.ledge(x-.46,x+.46,1.17,1.25,girt,.08);
    }
  }
  if(goods!=null) {
    // Packing cases, one on another, and two ash cans.
    const box=(x,out,y,s,h,tone)=>{
      const g=facadeFrame(datum+y,api)(xy(x-s/2,out),xy(x+s/2,out));
      g.ledge(0,s,0,h,tone,s*.8,shade(tone,.85));
      g.panel(0,s,h*.44,h*.56,shade(tone,.72),s*.8+.008);
      for(const e of [0,s-.09]) g.panel(e,e+.09,0,h,shade(tone,.78),s*.8+.01);
    };
    box(goods,.1,0,1.05,.82,'#a88a5e'); box(goods+1.12,.12,0,.85,.66,'#9a7a50'); box(goods+.05,.14,.82,.78,.6,'#b59668');
    const n=light?8:14;
    for(const x of [goods+2,goods+2.62]) {
      const ring=r=>Array.from({length:n},(_,k)=>xy(x+r*Math.cos(k*2*Math.PI/n),.38-r*Math.sin(k*2*Math.PI/n)));
      const can=()=>{ const a=ring(.24),b=ring(.27); a.forEach((v,k)=>api.strip(v,a[(k+1)%n],datum,datum+.74,'#8f9896',b[(k+1)%n],b[k])); };
      if(api.round) api.round(can,50); else can();
      api.slab(ring(.28),datum+.76,'#a3aba8');
    }
  }
  // Louvred vents: a cased opening with slats canted down and out.
  for(let k=0;k<vents;k++) {
    const x=w*(k+1)/(vents+1);
    if(door!=null && Math.abs(x-door)<1.4) continue;
    const y0=top-1.55,y1=top-.6,half=.55;
    panel(x-half,x+half,y0,y1,'#2a2724',.005);
    ledge(x-half-.08,x+half+.08,y0-.08,y0,girt,.07);
    ledge(x-half-.08,x+half+.08,y1,y1+.08,girt,.07);
    for(const e of [x-half-.08,x+half]) ledge(e,e+.08,y0,y1,girt,.07);
    if(!light) for(let y=y0+.1;y<y1-.05;y+=.16) {
      api.strip(xy(x-half,.06),xy(x+half,.06),datum+y,datum+y+.12,shade(wall,.9),xy(x+half,-.02),xy(x-half,-.02));
    }
  }
}

// Cut the lower light of each front window around a little pass-through.
// A metal tray sits on the counter just below the opening.
export function ticketWindow(g,datum,api,lintel,trim,centre=false,centreTop=1.604) {
  const {w,xy,panel,ledge}=g, mid=w/2;
  const a=mid-.112,b=mid+.112,lo=1.049,hi=1.247,d=.014;
  for(const [l,r] of [[.017,a],[b,w-.017]])panel(l,r,lo,hi,'#364c56',d);
  // Raise the sash above the tray. Carter has a narrow centre
  // light between two posts. The other offices have a single
  // mullion, with the left light open to the cashier.
  const left=centre ? mid-.164 : .049, right=centre ? mid+.164 : mid-.022;
  const top=centre ? centreTop : lintel-.062;
  for(const [l,r] of [[.017,left],[right,w-.017]])
    panel(l,r,hi,lintel,'#364c56',d);
  panel(left,right,hi,1.314,'#364c56',d);
  panel(left,right,top,lintel,'#364c56',d);
  ledge(left,right,top,top+.031,trim,.042,blue);
  panel(a,b,lo,hi,'#171820',-.132);
  api.strip(xy(a,d),xy(a,-.132),datum+lo,datum+hi,'#81969e');
  api.strip(xy(b,-.132),xy(b,d),datum+lo,datum+hi,'#81969e');
  api.slab([xy(a,0),xy(b,0),xy(b,-.132),xy(a,-.132)],datum+lo,'#81969e');
  for(const q of [xy(a,-.132),xy(b,-.132),xy(b,d),xy(a,-.132),xy(b,d),xy(a,d)]) {
    api.vertex(q,datum+hi,'#465565');
  }
  ledge(a-.034,b+.034,hi,hi+.037,trim,.044,blue);
  for(const x of [a-.017,b+.017])ledge(x-.017,x+.017,lo,hi,trim,.044,blue);
  ledge(a-.05,b+.05,lo-.012,lo+.009,'#d4d6d2',.134,'#81969e');
  if(!api.light) {
    for(const x of [a-.017,b+.017])panel(x-.005,x+.005,lo+.008,hi,'#bfc8c5',.049);
  }
}

export function drawShows(record,datum,bottom,api) {
  const {strip,vertex,slab,light}=api;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  for(const [i,{pts:p,height_m:h,wall,roof}] of record.parts.entries()) {
    const f=frame(p[0],p[3]), {w,xy,panel,ledge}=f, m=w/2;
    const entrance=(...args)=>showEntrance(f,datum,bottom,api,h,wall,...args);
    for(let j=1;j<4;j++) strip(p[j],p[j-1],bottom,datum+h,wall);
    slab(p,datum+h,roof);
    // T-4436: the sides and back are board walls, battened and braced, with a stage door.
    for(let j=1;j<4;j++) {
      const g=frame(p[j],p[j-1]);
      // T-4624: the long north and south walls keep the front's paint only at the drive's end.
      const back=['#e9dfc6','#d9c39a','#e4d6b8'][i], end=['#c9b48c','#a98a5c','#9c6a50'][i];
      if(j===2) dressBack(g,datum,api,h,wall,{door:g.w*.3,vents:2,bottom,paint:back,
        windows:i===2?[g.w*.62,g.w*.74,g.w*.86]:[g.w*.72],goods:i===1?g.w*.52:null,leanTo:null});
      else dressBack(g,datum,api,h,wall,{bottom,paint:end,brace:i===2,windows:i===2?[g.w*.3,g.w*.5,g.w*.7]:[]});
    }
    // Keep the traced shell and stop walkers at each projecting booth.
    // The folded marquee is overhead and the pavement below stays clear.
    const solid=(...paths)=>api.walkEdges(record.parts[i],...paths);
    solid([...p,p[0]]);
    if(i===1) { const g=frame(p[2],p[1]),x=g.w*.52; solid([g.xy(x-.6),g.xy(x-.6,1),g.xy(x+2.9,1),g.xy(x+2.9)]); }
    // The elongated verticals and short arcs are easiest to see in
    // ODDITORIUM. BELIEVE IT and NOT share a baseline around a small OR.
    const narrow={
      O:[[[.12,.24],[.12,.76],[.18,.89],[.33,.96],[.57,.96],[.72,.89],
        [.78,.76],[.78,.24],[.72,.11],[.57,.04],[.33,.04],[.18,.11],[.12,.24]]],
      I:[[[.45,0],[.45,1]]],
      D:[[[.12,.06],[.12,.94],[.52,.94],[.68,.86],[.78,.68],[.78,.32],
        [.68,.14],[.52,.06],[.12,.06]]],
      B:[[[.12,.06],[.12,.94],[.6,.94],[.78,.84],[.78,.63],[.61,.51],
        [.79,.39],[.79,.16],[.62,.06],[.12,.06]],[[.12,.51],[.61,.51]]]
    };
    const condensed={...narrow,
      A:[[[.044,.01],[.4,.928],[.5,.928],[.856,.01]],[[.208,.382],[.692,.382]]],
      M:[[[.063,0],[.063,.91],[.13,.91],[.45,.41],[.77,.91],[.837,.91],[.837,0]]],
      N:[[[.08,0],[.08,.933],[.157,.933],[.743,.067],[.82,.067],[.82,1]]],
      V:[[[.024,1],[.403,.07],[.497,.07],[.876,1]]],
      W:[[[.014,1],[.163,.07],[.226,.07],[.44,.617],[.688,.07],[.748,.07],[.893,1]]]
    };
    // Keep the folded canopy and the elevated Ripley panel in their
    // own planes. Measure the air between the letters on those planes.
    function legend(text,center,y,width,height,tint,depth,face=f,write=word) {
      write({xy:(x,z)=>face.xy(x,depth+z)},text,center-width*.48,y,height,tint,
        {glyphs:condensed,radius:.069,depth:height*.07,width:width*.96,gap:width*.16/text.length});
    }
    function triangle(a,b,c,tint,d) {
      for(const [x,y] of [a,b,c]) vertex(xy(x,d),datum+y,tint);
    }
    // A closed half-oval moulding. The returns show most clearly on
    // the two small hoods higher than Ripley's slotted piers.
    function crown(center,half,base,rise,front,back,tint,edge,rim=.96) {
      const n=half>2 ? (light?16:36) : (light?8:14);
      const point=(k,r=1)=>[center-half*r*Math.cos(k*Math.PI/n),base+rise*r*Math.sin(k*Math.PI/n)];
      for(let k=0;k<n;k++){
        const a=point(k), b=point(k+1), c=point(k,rim), d=point(k+1,rim);
        triangle([center,base],d,c,tint,front);
        triangle(a,c,d,edge,front);
        triangle(a,d,b,edge,front);
        triangle([center,base],a,b,edge,back);
        const points=[a,b,b,a];
        for(const j of [0,1,2,0,2,3]) {
          const [x,y]=points[j];
          vertex(xy(x,j<2?front:back),datum+y,edge);
        }
      }
      const sole=[xy(center-half,back),xy(center+half,back),xy(center+half,front),xy(center-half,front)];
      for(const j of [0,1,2,0,2,3])vertex(sole[j],datum+base,tint);
    }
    // Narrow return lights, front glazing, counter opening and stepped
    // cornice. The little kiosk sits well below the stork marquee.
    function booth(x,width,out=0) {
      const r=width/2, small=i!==1;
      const cap=small?1.866:2.15, lintel=small?1.788:2.06, post=small?1.827:2.12;
      const pts=[xy(x-r,out),xy(x-r,out+.39),xy(x-r+.21,out+.63),
        xy(x+r-.21,out+.63),xy(x+r,out+.39),xy(x+r,out)];
      if(out) {
        solid([xy(x-r),...pts,xy(x+r)]);
        strip(xy(x-r),pts[0],bottom,datum+cap,blue);
        strip(pts[5],xy(x+r),bottom,datum+cap,blue);
      } else solid(pts);
      for(let j=1;j<pts.length;j++) {
        const g=frame(pts[j-1],pts[j]), b=g.w;
        g.panel(0,b,.015,1.049,i===2?red:blue,0);
        if(j===3) {
          ticketWindow(g,datum,api,lintel,'#b7924e');
          g.ledge(b/2-.028,b/2+.028,1.32,post,gold,.049);
          g.ledge(.01,b-.01,1.284,1.32,cream,.042);
        } else g.panel(0,b,1.049,lintel,'#435966',.014);
        g.ledge(-.025,.025,.015,post,cream,.03);
        if(j===5)g.ledge(b-.025,b+.025,.015,post,cream,.03);
        if(!light) {
          g.panel(.056,b-.056,.16,.91,gold,.022);
          g.panel(.076,b-.076,.18,.89,i===2?red:blue,.031);
          g.panel(.043,b-.043,small?1.67:1.87,small?1.698:1.899,gold,.03);
          if(i!==1) {
            g.ledge(0,b,.022,.118,dark,.061);
            g.ledge(0,b,.923,.974,'#b7924e',.098);
            if(j!==3)g.panel(.044,b-.044,1.057,1.073,'#81969e',.021);
          }
        }
        g.ledge(0,b,.971,1.049,cream,.123,blue);
        g.ledge(0,b,lintel,cap,gold,.071,blue);
      }
      // Set the back board inside the recess, giving the cashier
      // space to bend an elbow behind the tray. Ripley's projecting
      // booth already has returns running back to the wall.
      const left=xy(x-r,out-.113),right=xy(x+r,out-.113);
      if(!out) {
        strip(left,pts[0],bottom,datum+cap,blue);
        strip(pts[5],right,bottom,datum+cap,blue);
      }
      strip(right,left,bottom,datum+cap,blue);
      strip(left,right,bottom,datum+cap,'#352c29');
      slab([left,...pts,right],datum+.018,'#604834');
      slab([left,...pts,right],datum+cap,blue);
      if(small) {
        ledge(x-r-.048,x+r+.048,cap+.09,cap+.148,'#b7924e',out+.652,blue);
        ledge(x-r+.024,x+r-.024,cap+.148,cap+.234,blue,out+.593);
      }
      ledge(x-r-.076,x+r+.076,cap,small?1.957:2.238,cream,out+.71);
    }
    function globe(x,y,out,r) {
      // Closed rings and pole fans keep the lamps solid at street level.
      // T-4593: sides enough for a round outline on a phone, and the
      // whole ball shaded as one curved surface.
      const n=light?14:20, rows=light?8:10;
      function point(j,k) {
        const lat=Math.PI*(j/rows-.5),lon=2*Math.PI*k/n;
        const a=r*Math.cos(lat);
        vertex(xy(x+a*Math.cos(lon),out-a*Math.sin(lon)),datum+y+r*Math.sin(lat),'#faedcf');
      }
      // Short stepped socket between the bracket and the opal glass.
      if(!light) {
        const bracket=frame(xy(0,out-.159),xy(w,out-.159));
        bracket.ledge(x-.126,x+.126,y-r-.048,y-r+.017,'#81969e',.298,blue);
        bracket.ledge(x-.149,x+.149,y-r+.017,y-r+.048,'#bfc8c5',.324,blue);
      }
      const ball=()=>{
        for(let j=0;j<rows;j++)for(let k=0;k<n;k++) {
          if(j) {point(j,k);point(j,k+1);point(j+1,k+1);}
          if(j<rows-1){point(j,k);point(j+1,k+1);point(j+1,k);}
        }
      };
      if(api.round) api.round(ball,50); else ball();
    }
    if(i===0) {
      // The photograph has tall straight sides below a broad curve.
      // Spring it above the roof so the upper corners stay full.
      const spring=6.124;
      frame(xy(0,-.053),xy(w,-.053)).ledge(0,w,h,spring,cream,.109,blue);
      panel(w,0,h,spring,blue,-.053);
      for(const x of [0,w-.123])panel(x,x+.123,h,spring,blue,.062);
      crown(m,m,spring,3.048,.056,-.053,cream,blue,.974);
      // Narrow red capitals stand off the rounded face. Rotate each
      // letter about its own centre so its strokes stay parallel.
      const text='A REAL TWO-HEADED BABY';
      const pitch=c=>c===' ' ? .81 : c==='-' ? .75 : 1;
      const length=[...text].reduce((s,c)=>s+pitch(c),0);
      let cursor=-length/2;
      for(const c of text) {
        const a=(cursor+pitch(c)/2)*2.19/length, s=Math.sin(a), t=Math.cos(a);
        const curved=signWriter(0,{light,vertex:([u,d],y,tint)=>{
          vertex(xy(m+(3.908+y)*s+u*t,d),datum+h+(3.914+y)*t-u*s,tint);
        }});
        const face={xy:(x,d)=>[(x/.667-.45)*.304,.057+d]};
        curved(face,c,0,0,.667,red,{glyphs:condensed,depth:.063,radius:.067});
        cursor+=pitch(c);
      }
      // Painted stork and closed parcel. Trace the contour, then lay in
      // the cream, grey and ochre masses under the finer brush strokes.
      // Drawing coordinates refer to the 934 x 557 Midway print.
      const paper='#fffbed', shadow='#c5ab8c', dusk='#47565b', feather='#919592';
      function mark([u,d],v,tint) {
        const x=3.17+(u-395)*.052-.000046*(u-419)**2;
        // Keep offsets just large enough for the layers to read from
        // the camera position without a visible relief at close range.
        vertex(xy(x,.056+(d-.056)*.614),datum+h+(243+v-.89*(x-3))/(25.53+x*.385),tint);
      }
      const paint=signWriter(0,{light:true,vertex:mark});
      // Soften the turns in the paint at walking distance. Leave the
      // bill and the point of the long wing sharp.
      function soften(path) {
        if(light)return path;
        return path.flatMap(([u,v],i)=>{
          if(!i || i===path.length-1 || u>470)return [[u,v]];
          return [path[i-1],path[i+1]].map(([x,y])=>[u+(x-u)*.228,v+(y-v)*.228]);
        });
      }
      function wash(tint,d,...pairs) {
        const points=[];
        for(let i=0;i<pairs.length;i+=2)points.push([pairs[i],pairs[i+1]]);
        const path=soften(points).map(([x,y])=>new Vector2(x,-y));
        for(const tri of ShapeUtils.triangulateShape(path,[]))
          for(const j of tri)mark([path[j].x,d],path[j].y,tint);
      }
      function brush(tint,r,d,...strokes) {
        for(const path of strokes) {
          const stroke=soften(path).map(([x,y])=>[x,-y]);
          paint({xy:(x,z)=>[x,z]},'P',0,0,1,tint,{radius:r,depth:d,glyphs:{P:[stroke]}});
        }
      }
      brush(red,.73,.065,[[441,183],[456,181],[468,178],[471,175]],
        [[444,186],[459,183],[472,180],[474,178]]);
      wash(paper,.067,401,171,405,169,410,169,416,170,428,174,432,178,438,179,
        446,184,449,191,457,195,478,214,461,205,443,198,435,194,429,196,423,196,
        419,194,417,191,416,180,414,174,410,173,404,174);
      wash(shadow,.074,415,175,418,177,419,185,421,192,426,194,436,192,430,196,
        432,199,424,197,419,195,417,191);
      wash(dusk,.075,436,179,441,179,446,183,448,188,449,192,456,195,478,214,
        454,198,441,192,444,191,440,187,435,184,439,184);
      wash(feather,.081,425,184,434,182,440,184,447,190,455,195,466,204,477,213,
        460,204,442,196,434,194,437,192,430,191,435,189,427,188,421,190);
      wash(paper,.087,424,185,430,183,437,184,444,188,449,194,458,199,469,209,
        454,202,441,197,445,196,434,194,442,193,432,191,435,189,429,188,421,190);
      wash(red,.075,390,175.5,401,170,404,173,399,173);
      brush(dusk,.48,.094,[[390,175.5],[401,170],[405,169],[411,168.8],[416,170],
          [426,173],[431,176],[432,178]],
        [[401,170],[404,174],[410,173],[414,174],[416,180],[417,191],[419,194],[423,196],
          [429,196],[435,194]],[[430,177],[436,178],[441,179],[446,183]],
        [[448,190],[456,195],[478,214],[461,205],[443,198]]);
      wash(dark,.091,404.6,171,404.9,170.23,405.8,170.07,406.64,170.65,406.44,171.47,
        405.8,172.01,404.94,171.69);
      brush(shadow,.52,.096,[[416,181],[425,178],[430,179]],[[439,189],[430,187],[421,190]]);
      // Knotted sling below the bill.
      wash(paper,.066,401,174,403,176,406,187,414,200,412,204,409,206,
        403,205,398,201,397,197,399,189,402,178);
      wash('#ceb39a',.073,401,175,403,177,406,188,414,200,411,205,408,206,
        407,201,411,198,405,192,399,194,403,188);
      brush(dusk,.482,.08,[[400,174],[398,170],[402,171],[404,174],[400,173],
        [402,177],[406,188],[411,195],[414,200],[412,204],[409,206],[403,205],
        [398,202],[397,197],[400,188],[402,177]]);
      brush(red,.685,.087,[[397,198],[402,196],[408,191]],[[402,203],[404,200],[411,196]]);
      if(!light) {
        brush(shadow,.32,.103,[[456,181],[469,176]],[[459,183],[473,179]],
          [[420,180],[424,179],[426,179]],[[414,174],[411,171],[409,171]]);
        brush(feather,.36,.102,[[445,192],[455,197],[466,205]],
          [[438,195],[449,198],[460,204]],[[438,192],[433,190],[427,190],[422,192]],
          [[410,198],[407,201],[407,204]],[[399,192],[403,191],[405,189]]);
        brush(paper,.267,.106,[[405,170.8],[405.5,170.8]],[[402,172],[400,172]],
          [[443,192],[452,196],[463,204]],[[402,195],[407,191]]);
        // Narrow flight feathers, the trailing edge of the folded neck, and
        // catches of light in the pleats of the sling.
        brush('#b4a999',.246,.11,[[419,185],[423,182],[429,181],[434,181]],
          [[423,193],[426,191],[431,191]],[[428,194],[434,193],[438,192]],
          [[432,185],[440,187],[447,191]],[[441,196],[451,200],[459,204]],
          [[402,177],[404,187],[401,191]],[[405,201],[405,204],[408,205]]);
        brush('#e6d7bc',.427,.114,[[411,173],[414,173],[417,175],[419,182]],
          [[426,185],[430,184],[438,186]],[[446,198],[454,201],[461,205]],
          [[400,195],[404,193],[406,190]],[[404,203],[402,202],[400,200]]);
        brush(paper,.317,.119,[[408,173],[412,172],[415,174],[417,179]],
          [[421,184],[429,180],[437,181]],[[433,190],[438,190],[444,193]],
          [[399,197],[402,197],[405,195]],[[407,199],[409,198],[411,198]]);
      }
      entrance(2.51,6.79,2.26,.79,'#6a5950');
      panel(2,w-2,2.26,3.018,dark,.047);
      panel(.01,w-.01,3.018,h,cream,.056);
      for(const x of [2.506,6.794]) {
        ledge(x-.211,x+.211,.04,3.061,'#1b2025',.167);
        ledge(x-.061,x+.061,.049,2.95,blue,.231);
      }
      // Projecting poster cases and uneven dark top fringes. Only the
      // heading on the right is clear in both prints. Retain the broken
      // rows of pigment below it without supplying a transcription.
      for(const left of [true,false]) {
        const a=left ? .018:w-2.505, b=left?2.505:w-.018;
        const top=left?3.908:3.835, ink='#796450';
        solid([xy(a),xy(a,.281),xy(b,.281),xy(b)]);
        ledge(a,b,.026,3.354,blue,.235);
        panel(a+.078,b-.078,.138,3.18,cream,.244);
        ledge(a-.021,b+.021,.027,.15,dark,.28);
        ledge(a-.045,b+.045,3.153,3.324,'#d1bd99',.495,blue);
        ledge(a-.042,b+.042,3.315,top,dark,.731,blue);
        if(left) {
          ledge(.026,2.337,3.789,4.393,'#23262b',.493,blue);
          ledge(1.376,1.786,4.273,5.084,blue,.375);
          ledge(1.336,1.826,4.997,5.089,'#3b4c53',.415);
        }
        const n=light?8:14, width=(b-a+.123)/n;
        for(let j=0;j<n;j++) {
          const x=a-.062+width*j, z=.78+.026*Math.sin(5*j);
          const tint=['#28343b','#273039','#313a40'][j%3];
          ledge(x,x+width*.935,3.303,top+.043+.047*Math.cos(2*j),tint,z);
          triangle([x,3.303],[x+width*.478,3.248],[x+.935*width,3.303],tint,z);
        }
        for(const t of [a+.059,b-.059]) {
          ledge(t-.019,t+.019,.151,3.15,'#b7924e',.266);
          if(!light)for(const y of [.216,1.569,3.06])panel(t-.011,t+.011,y,y+.024,cream,.272);
        }
        const poster=signWriter(datum,{light:true,vertex});
        const daub=(stroke,tint,radius,depth)=>poster(f,'P',0,0,1,tint,
          {glyphs:{P:[soften(stroke)]},radius,depth});
        // Group the surviving dark spots by their relative position
        // across each line. No words could be established below SEE THIS.
        function traces(x,y,positions) {
          for(const [k,offset] of positions.entries()) {
            const u=x+offset, v=y+.013*Math.sin(k*3.9)-.02*offset;
            const dx=.029*Math.sin(3.6*k+1), dy=.024+.013*Math.cos(k*2.41);
            daub([[u+dx,v+dy],[u,v],[u-dx*.5,v-dy]],k%3===0?ink:'#997357',.018,.263);
            if(!light) {
              daub([[u-.042,v-.005],[u+.017,v],[u+.044,v+.011]],shadow,.019,.252);
              daub([[u-.025,v+dy*.48],[u,v+.008],[u+.02,v-.021]],'#bf9469',.009,.269);
            }
          }
        }
        if(left) {
          traces(.907,1.694,[0,.112,.241,.525,.658,.757,.885,.971]);
          daub([[.84,1.218],[.896,1.366],[1.117,1.451],[1.356,1.478],[1.609,1.404],
            [1.82,1.279],[1.877,1.071],[1.793,.857],[1.654,.731],[1.341,.653]],
            '#d3bb97',.022,.252);
          daub([[.843,1.324],[.812,1.187],[.862,1.136],[.813,1.052],[.929,.989],
            [1.12,.794],[1.207,.794]],'#907355',.036,.264);
          daub([[.964,1.316],[1.011,1.168],[1.174,1.093],[1.441,1.05]],shadow,.041,.263);
          daub([[1.208,.858],[1.341,.931],[1.442,.897],[1.524,.939]],'#c29779',.034,.26);
          if(!light)daub([[1.016,1.322],[.964,1.217],[.985,1.104],[1.128,.913]],'#dbc098',.023,.271);
        } else {
          legend('SEE THIS',8.568,2.309,1.538,.196,blue,.246);
          traces(7.731,1.934,[0,.096,.262,.418,.578,.743,.91,1.131,1.259,1.389]);
          traces(8.039,1.485,[0,.137,.214,.374,.544,.681,.827]);
          traces(8.197,1.05,[0,.176,.357]);
          // Keep the faint contour at lower right indistinct.
          daub([[9.095,1.685],[9.084,1.55],[9.137,1.474],[9.085,1.328],
            [9.173,1.161],[9.101,.98]],ink,.042,.256);
          daub([[9.271,1.812],[9.334,1.674],[9.346,1.469],[9.309,1.319],
            [9.359,1.167],[9.345,.856]],shadow,.026,.254);
          daub([[9.247,1.846],[9.213,1.916],[9.249,1.974],[9.309,1.941],
            [9.324,1.873],[9.289,1.827]],ink,.031,.261);
          daub([[9.079,1.46],[9.162,1.401],[9.21,1.424],[9.322,1.473]],'#ad8b6d',.032,.26);
          if(!light)daub([[9.217,1.766],[9.246,1.522],[9.219,1.244],[9.17,1.034]],'#d8c29e',.042,.252);
        }
      }
      // The canopy breaks at the end of the long inscription. As in
      // the photograph both top and bottom edges dip at this mitre.
      const hood=[xy(1.875,.198),xy(1.875,2.39),xy(6.886,2.39),xy(7.721,.597),xy(7.721,.198)];
      const low=[2.238,2.23,2.111,2.247,2.24], high=[3.23,3.26,3.074,3.247,3.221];
      for(let j=1;j<hood.length;j++) {
        const g=frame(hood[j-1],hood[j]);
        const level=(row,x)=>row[j-1]+(row[j]-row[j-1])*x/g.w;
        function band(a,b,tint,d=0,inset=0) {
          const end=g.w-inset;
          for(const [x,k] of [[inset,a],[end,a],[end,b],[inset,a],[end,b],[inset,b]]) {
            vertex(g.xy(x,d),datum+level(low,x)*(1-k)+level(high,x)*k,tint);
          }
        }
        band(0,1,cream);
        band(.091,.665,blue,.015,.081);
        band(.681,.72,'#c8ac79',.014);
        if(!light) {
          band(.119,.136,'#81969e',.021,.086);
          band(.851,.879,'#ead6ad',.008);
        }
        if(j===2) {
          const tilted=signWriter(0,{light,vertex:([x,z],y,tint)=>{
            vertex(g.xy(x,z),datum+level(low,x)+y,tint);
          }});
          legend(text,g.w/2,.25,g.w-.442,.274,cream,.016,{xy:(x,z)=>[x,z]},tilted);
        }
      }
      for(let j=1;j<hood.length-1;j++){
        for(const k of [0,j,j+1])vertex(hood[k],datum+high[k],cream);
        for(const k of [0,j+1,j])vertex(hood[k],datum+low[k],blue);
      }
      booth(4.018,1.763);
    } else if(i===1) {
      // Clif Wilson's Snake Show. The uneven canes are the "jungle front"
      // of The Billboard, June 3, 1933, p. 61. See MIDWAY.md for the two
      // prints of the pole lettering and the uncertain reading of 30 FT.
      entrance(.55,w-.55,2.46,.92,'#805934');
      panel(.55,w-.55,2.46,3.04,dark,.04);
      const count=light?57:111, pitch=w/count;
      const colors=['#a58456','#caa365','#b48953','#c69b63','#98754c'];
      // Round the exposed side of each pole and close the back and cut
      // end. Vary the node spacing so no continuous stripe crosses the row.
      for(let k=0;k<count;k++) {
        const x=pitch*(k+.5), rise=8.9+1.1*x/w+.48*Math.cos(k*1.3)+.32*Math.sin(k*3.15);
        const center=.073+.011*Math.sin(12*k), radius=pitch*(.462+.026*Math.sin(k*4.2));
        const shade=colors[(k*7+Math.floor(k/6))%5];
        const segments=light?3:5;
        const ring=Array.from({length:segments+1},(_,i)=>{
          const angle=Math.PI*i/segments;
          return xy(x-radius*Math.cos(angle),center+Math.min(radius,.067)*Math.sin(angle));
        });
        ring.push(xy(x+.76*radius,center-.039),xy(x-.76*radius,center-.039));
        slab(ring,datum+rise,'#d7b281');
        for(let i=0;i<ring.length;i++){
          strip(ring[i],ring[(i+1)%ring.length],datum+3,datum+rise,shade);
        }
        if(!light) {
          for(let j=0;j<5;j++){
            const y=3.33+j*1.13+.27*Math.sin(k+j*1.35), v=center+radius+.003;
            panel(x-.85*radius,x+.85*radius,y,y+.023,'#715538',v);
            panel(x-.77*radius,x+.77*radius,y+.023,y+.039,'#d7b281',v);
          }
        }
      }
      for(const y of [4.02,5.06,5.7,7.16]) ledge(.025,w-.025,y,y+.053,'#685133',.16);
      for(let j=0;j<8;j++) {
        const x=.14+(w-.28)*j/7;
        ledge(x-.037,x+.037,3.1,8.26+1.1*x/w,'#61402a',.178);
      }
      // The high narrow capitals stand proud of the poles. Their dark
      // returns show underneath and on the right of the pale faces.
      const block={...narrow,
        A:[[[.06,.03],[.39,.93],[.51,.93],[.84,.03]],[[.21,.4],[.69,.4]]],
        V:[[[.06,.98],[.38,.075],[.52,.075],[.84,.98]]],
        M:[[[.06,.015],[.06,.92],[.15,.92],[.45,.43],[.75,.92],[.84,.92],[.84,.015]]],
        N:[[[.09,.015],[.09,.91],[.19,.91],[.71,.09],[.81,.09],[.81,.98]]],
        T:[[[.02,.93],[.88,.93]],[[.45,.93],[.45,.015]]],
        G:[[[.78,.74],[.78,.84],[.66,.94],[.25,.94],[.11,.83],[.11,.16],
          [.25,.055],[.66,.055],[.78,.16],[.78,.49],[.47,.49]]],
        R:[[[.11,.015],[.11,.935],[.64,.935],[.77,.83],[.77,.6],[.64,.5],
          [.11,.5]],[[.42,.5],[.81,.04]]],
        0:narrow.O,
        3:[[[.11,.84],[.2,.95],[.64,.95],[.78,.85],[.78,.6],[.62,.51],
          [.32,.51]],[[.62,.51],[.78,.42],[.78,.14],[.65,.05],[.19,.05],[.1,.15]]],
        S:[[[.78,.78],[.78,.86],[.68,.95],[.22,.95],[.11,.86],[.11,.61],
          [.22,.51],[.68,.51],[.78,.41],[.78,.14],[.67,.05],[.2,.05],[.11,.14],[.11,.23]]],
      };
      function capitals(label,left,right,y,h) {
        const face={xy:(t,z)=>xy(t,.185+z)};
        const style={glyphs:block,width:right-left,gap:h*.067,outerRadius:.13};
        word(face,label,left,y,h,dark,{...style,depth:.082,radius:.13});
        word(face,label,left,y+.026,h,'#ffe6ac',
          {...style,depth:.115,radius:.076,inlay:true});
      }
      capitals('GIANT',1.77,4.04,4.91,.954);
      capitals('30 FT',4.27,6.10,4.91,.954);
      capitals('MONSTERS',6.35,10.57,4.91,.954);
      for(const left of [1.99,7.91]) capitals('ALIVE',left,left+2.11,3.995,.737);
      // The shallow tapered motif on the awning is visible below the
      // lettering. No surviving caption identifies what it represents.
      ledge(.24,w-.24,2.47,3.58,cream,1.07);
      for(let j=0;j<20;j++) {
        const x=2.38+.41*j,top=t=>3.088+.27*Math.sin(t*Math.PI/20);
        triangle([x,2.995],[x+.41,2.995],[x+.41,top(j+1)],blue,1.084);
        triangle([x,2.995],[x+.41,top(j+1)],[x,top(j)],blue,1.084);
        const l=.28+j*.535;
        ledge(l,l+.531,2.361,2.563,j%2?'#caa072':'#cc8058',1.108);
        triangle([l,2.361],[l+.267,2.265],[l+.531,2.361],j%2?'#caa072':'#cc8058',1.108);
      }
      triangle([2.15,3.455],[2.38,2.995],[3.06,3.106],blue,1.088);
      booth(2.18,1.31);
      booth(w-2.18,1.31);
      // T-4593. In the street photograph a pale umbrella on a pole stands
      // before this front (934 x 557: canopy x 212-253, peak y 297, a pale
      // box under it at 219-227, 340-357). The box's foot puts the pair a
      // few metres out from the wall, which moves them from under 30 FT,
      // where they appear, to the MONSTERS end. About 1.7 m across with the
      // peak at 2.2 m. The gores, the box's trim and the colours are
      // estimates; it is kept clear of the north ticket window's approach.
      {
        const cx=8.5, out=3.7, R=.85, rim=1.8, peak=2.22, gores=light?8:12;
        const ring=k=>{const t=k*2*Math.PI/gores; return xy(cx+R*Math.cos(t),out+R*Math.sin(t));};
        const hub=xy(cx,out);
        for(let k=0;k<gores;k++) {
          const a=ring(k), b=ring(k+1), tint=k%2?'#efe4c8':'#dccba6';
          // Cloth is one sheet seen from both sides.
          vertex(hub,datum+peak,tint); vertex(a,datum+rim,tint); vertex(b,datum+rim,tint);
          vertex(hub,datum+peak,'#c2b392'); vertex(b,datum+rim,'#c2b392'); vertex(a,datum+rim,'#c2b392');
          strip(b,a,datum+rim-.1,datum+rim,tint);
          strip(a,b,datum+rim-.1,datum+rim,'#c2b392');
          if(!light) {
            // A rib under each seam.
            const m=xy(cx+.03*Math.cos(k*2*Math.PI/gores),out+.03*Math.sin(k*2*Math.PI/gores));
            vertex(m,datum+peak-.05,dark); vertex(a,datum+rim-.012,dark); vertex(a,datum+rim+.012,dark);
            vertex(m,datum+peak-.05,dark); vertex(a,datum+rim+.012,dark); vertex(a,datum+rim-.012,dark);
          }
        }
        const pole=k=>{const t=k*Math.PI/3; return xy(cx+.024*Math.cos(t),out+.024*Math.sin(t));};
        const shaft=()=>{for(let k=0;k<6;k++) strip(pole(k+1),pole(k),datum,datum+peak+.09,'#6d5a45');};
        if(api.round) api.round(shaft,65); else shaft();
        slab(Array.from({length:6},(_,k)=>pole(k)),datum+peak+.09,'#6d5a45');
        // The ticket seller's box beside the pole.
        const a=xy(cx+.1,out-.18), b=xy(cx+.68,out-.18), box=frame(a,b);
        box.ledge(0,box.w,0,1.0,'#e9dfc6',.46,'#d3c7a8');
        frame(b,a).panel(0,box.w,0,1.0,'#d3c7a8',0);
        box.ledge(-.03,box.w+.03,1.0,1.05,blue,.49);
        frame(xy(cx+.71,out-.21),xy(cx+.07,out-.21)).panel(0,box.w+.06,1.0,1.05,blue,0);
        if(!light) box.panel(.07,box.w-.07,.14,.86,red,.465);
      }
    } else {
      // The dark lower stage is offset towards Carter. A much paler
      // stepped parapet almost reaches the underside of the high sign.
      const zinc='#81969e', stone='#dbbe99', slate='#465c69', recess='#181c23';
      ledge(5.38,15.46,4.94,9.65,stone,.092);
      ledge(6.72,14.51,9.65,10.29,stone,.092);
      ledge(7.37,14,10.29,10.654,stone,.092);
      entrance(6.31,12.62,3.48,1.13,slate);
      panel(5.4,13.42,3.48,4.99,recess,.04);
      panel(5.4,6.31,.015,3.48,recess,.04);
      panel(12.62,13.42,.015,3.48,recess,.04);
      for(const side of [-1,1]) {
        // The outer edge of each pier rises higher than the inner slab.
        // The vertical light stripe sits down inside two dark channels.
        const t=side<0?4.12:14.61, blade=t+.805*side, top=side<0?8.74:9.038;
        const left=t-1.507, right=t+(side<0?1.507:1.207);
        solid([xy(left),xy(left,.758),xy(right,.758),xy(right)]);
        ledge(left,right,.014,top,slate,.677,blue);
        ledge(left,right,.03,2.45,recess,.69,blue);
        const hood=top+1.09;
        ledge(blade-.63,blade+.549,2.44,hood,blue,.709,dark);
        ledge(blade-.353,blade+.353,2.75,top+.02,cream,.737);
        for(const s of [-1,1]){
          const rail=blade+s*.431;
          ledge(rail-.076,rail+.076,2.5,hood,dark,.832,blue);
          if(!light) {
            panel(rail-.013,rail+.013,2.62,hood-.056,zinc,.838);
            const x=blade+s*.217;
            ledge(x-.04,x+.04,top+.064,hood-.09,zinc,.753);
          }
        }
        crown(blade,.785,hood,.649,.662,side<0 ? .264 : .079,slate,blue,.918);
        ledge(blade-.892,blade+.892,hood-.095,hood+.012,'#f5deba',.838,stone);
        triangle([blade-.844,hood-.084],[blade,hood-.54],[blade+.844,hood-.084],cream,.844);
        // Lower edge banding and the small pale recessed panels beside
        // the opening are visible below the globes in both prints.
        const bay=t-.587*side;
        if(side>0) {
          ledge(bay-.598,bay+.598,.077,1.964,blue,.745);
          panel(bay-.46,bay+.46,.264,1.795,stone,.755);
          if(!light) {
            panel(bay-.431,bay+.431,.31,1.74,'#e6d4b7',.769);
            for(const dx of [-.51,.51])ledge(bay+dx-.018,bay+dx+.018,.244,1.834,zinc,.787);
            ledge(bay-.559,bay+.559,.188,.246,stone,.818,blue);
          }
        }
        ledge(blade-.244,blade+.244,1.724,1.973,stone,.757);
        triangle([blade-.244,1.726],[blade,1.432],[blade+.244,1.726],stone,.758);
        for(const y of [2.031,2.263,2.495])ledge(left-.036,right+.036,y,y+.076,zinc,.792,blue);
        if(!light) {
          ledge(left,right,.084,.216,slate,.776);
          for(const dx of [-.767,-.421,.421,.767]) {
            const x=bay+dx;
            ledge(x-.019,x+.019,2.617,top-.09,'#536c78',.699);
          }
        }
        const lamp=side<0 ? blade+.619 : t+1.479, out=side<0 ? .942 : .539;
        ledge(lamp-.221,lamp+.14,3.48,4.002,dark,out+.04);
        ledge(lamp-.167,lamp+.167,3.836,3.937,gold,out+.125);
        if(!light) {
          ledge(lamp-.14,lamp+.14,3.934,3.993,zinc,out+.151,blue);
          ledge(lamp-.066,lamp+.066,3.521,3.808,'#b7924e',out+.051);
        }
        globe(lamp,4.174,out,side<0 ? .244 : .208);
      }
      // Broad dark jambs and double fascia under the little row of
      // evenly spaced dark fittings. Keep the entrance closed.
      for(const x of [6.09,12.84]){
        ledge(x-.262,x+.262,.067,4.824,blue,.306,recess);
        ledge(x-.121,x+.121,.067,4.824,slate,.448);
        if(!light)panel(x-.024,x+.024,.1,4.67,zinc,.455);
      }
      // Two bright runs of canted windows, one below the left pier
      // and one just to the left of the centre of the opening.
      booth(5.475,1.664,.779);
      booth(9.136,1.634);
      ledge(6.41,13.04,4.7,4.825,blue,.72);
      ledge(6.23,13.43,4.821,5.058,stone,.947);
      ledge(6.51,13.05,3.55,4.636,dark,.188,blue);
      ledge(6.45,12.664,3.471,3.59,stone,.359,blue);
      for(const y of [3.608,4.604])ledge(6.62,12.95,y,y+.052,zinc,.225);
      // T-4593: the ten hooded fittings in the print stand in a row over
      // this fascia, so after dark the letters take their light (the paint
      // is its own pigment so fair-materials can find it).
      legend('ODDITORIUM',9.798,3.712,5.006,.785,'#fff3d7',.189);
      const rail=frame(xy(0,.48),xy(w,.48));
      for(let k=0;k<10;k++) {
        const u=6.616+k*.684;
        rail.ledge(u,u+.12,5.048,5.175,dark,.163);
        rail.ledge(u-.075,u+.191,5.17,5.253,blue,.243);
        // The print resolves the row of dark fittings but no bulbs
        // in them. Keep the projecting hoods dark, even after sunset.
        if(!light) {
          rail.ledge(u-.084,u+.2,5.234,5.269,slate,.269,dark);
          rail.panel(u-.058,u+.178,5.184,5.224,zinc,.249);
        }
      }
      // The two narrow supports show through below the deep return
      // of the elevated board. Its rounded crest also has a solid back.
      const x=11.436;
      for (const dir of [-1,1]) {
        const t=x+dir*2.41;
        ledge(t-.279,t+.279,10.32,10.887,dark,.313);
      }
      ledge(x-.088,x+.088,10.443,10.801,blue,.254);
      const crest=frame(xy(0,-.245),xy(w,-.245)), center=10.837;
      crest.ledge(center-2.612,center+2.612,12.328,13.664,red,.709,'#713827');
      crown(center,2.148,13.662,.625,.47,-.245,red,'#713827',.896);
      // Both ends flare out above the baseline. Turn the narrow rim
      // round the two sloping edges of the sign cabinet.
      const board=(inset,d)=>[[-3.816,10.744],[3.816,10.744],[4.283,12.51],[-4.283,12.51]]
        .map(([u,y],j)=>[x+u-inset*Math.sign(u),y+(j<2?inset:-inset),d]);
      const quad=(p,q,r,s,tint)=>{
        for(const [u,y,d] of [p,q,r,p,r,s])vertex(xy(u,d),datum+y,tint);
      };
      const face=board(0,.748), back=board(0,-.022), outer=board(.074,.762), inner=board(.111,.762);
      quad(...face,blue);
      quad(back[3],back[2],back[1],back[0],dark);
      for(let j=0;j<4;j++) {
        const next=(j+1)%4;
        quad(back[j],back[next],face[next],face[j],dark);
        quad(outer[j],outer[next],inner[next],inner[j],zinc);
      }
      legend('BELIEVE IT',x-1.383,11.093,4.447,1.067,cream,.751);
      legend('OR',x+1.308,11.368,.692,.533,cream,.751);
      legend('NOT',x+2.695,11.093,1.733,1.067,cream,.751);
    }
  }
}
