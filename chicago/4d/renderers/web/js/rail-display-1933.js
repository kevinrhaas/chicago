/** Railroad Exhibition. Sanborn image 5, Official Guide pp. 49–50,
 * 220–221 and Newberry 2768, 2791. See RAIL-DISPLAY.md. */
import { signWriter } from './exhibition-signs-1933.js';
import { lampRow } from './night-lamps-1933.js';
import { WALK_LIFT } from './fair-walks.js';

const black='#1f2526', iron='#373e40', steel='#81969e', nickel='#d4d6d2';
const glass='#315264', timber='#655442', ivory='#f6e7c7', brass='#d2a65a';
const railTop=.245, deck=.135;

// T-4603. The traced paints are dark enough to read as black slabs in shade.
// The same hues, as gloss paint reads by day. Newberry 2779 shows the lining,
// the 6100 and the LMS on the British engine; no picture gives a colour.
const livery={burlington:'#667f64',scot:'#7a2a30',capitol:'#42628c',mexican:'#75845c',freight:'#3d4445'};
const gilt='#e3c27c', truck='#5c6567', journal='#7b8486';
const mahogany='#a87850', ceiling='#f6eed8', plush=['#86a07b','#b0615a'], shade='#d9c79b';
const digits={
  3:[[[.08,.93],[.64,.97],[.83,.79],[.66,.55],[.35,.52],[.69,.49],[.84,.22],[.65,.04],[.09,.08]]],
  X:[[[.05,.97],[.85,.03]],[[.05,.03],[.85,.97]]]
};
// The phone's letters turn their curves in fewer strokes.
const plain={...digits,
  O:[[[.25,.03],[.06,.24],[.06,.76],[.25,.97],[.65,.97],[.84,.76],[.84,.24],[.65,.03],[.25,.03]]],
  R:[[[.08,0],[.08,.95],[.6,.95],[.78,.82],[.78,.62],[.6,.49],[.08,.49]],[[.43,.49],[.81,0]]],
  B:[[[.09,.03],[.09,.97],[.58,.97],[.77,.85],[.77,.62],[.6,.51],[.82,.38],[.82,.15],[.62,.03],[.09,.03]],[[.09,.51],[.6,.51]]],
  D:[[[.09,.03],[.09,.97],[.55,.97],[.83,.72],[.83,.28],[.55,.03],[.09,.03]]],
  C:[[[.82,.78],[.62,.97],[.27,.97],[.06,.74],[.06,.26],[.27,.03],[.62,.03],[.82,.22]]],
  G:[[[.82,.78],[.62,.97],[.27,.97],[.06,.74],[.06,.26],[.27,.03],[.62,.03],[.84,.22],[.84,.49],[.5,.49]]],
  S:[[[.8,.84],[.6,.97],[.28,.97],[.1,.82],[.13,.64],[.76,.4],[.8,.18],[.6,.03],[.28,.03],[.09,.17]]],
  U:[[[.08,1],[.08,.26],[.28,.03],[.62,.03],[.82,.26],[.82,1]]]};
// Lettering along one side of a car or engine, centred on t.
function sideWord(axis,word,s,u,t,text,z,size,width,tint=gilt) {
  const glyphs=axis.light ? plain : digits;
  word({xy:(x,d)=>axis.xy(t+s*(width/2-x),s*(u+d))},text,0,z,size,tint,
    {inlay:true,depth:.012,radius:.075,glyphs,width,gap:size*.2,space:size*.75});
}
// A thin painted line round a panel.
function lined(axis,s,u,a,b,z,h,tint=gilt,t=.022) {
  const v=s*(u+.006);
  const line=(p,q,l,k)=>axis.quad([p,v,l],[q,v,l],[q,v,k],[p,v,k],tint,s>0);
  line(a,b,z,z+t); line(a,b,h-t,h); line(a,a+t,z+t,h-t); line(b-t,b,z+t,h-t);
}
// Coal heaped in a tender: a low uneven mound.
function coal(axis,a,b,half,z,light) {
  const n=light?6:12,m=light?4:6;
  const at=(i,j)=>{
    const x=i/n,y=j/m,k=Math.sin(12.9898*i+78.233*j)*43758.5453;
    const edge=i%n&&j%m;
    return [a+(b-a)*x,-half+2*half*y,z+(edge ? .1+.34*Math.sin(Math.PI*x)**.5*Math.sin(Math.PI*y)+.13*(k-Math.floor(k)) : 0)];
  };
  for(let i=0;i<n;i++)for(let j=0;j<m;j++)
    axis.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),(i*5+j*3)%4?'#2b2e30':'#474c4e');
}
const tau=Math.PI*2;

// Each registered rectangle starts at its north-west corner. t runs along
// the track, u across it to the left. Reverse both axes for the south engine.
function local(part,datum,{vertex,strip,light=false},reverse=false) {
  const [a,b,c,d]=part.pts;
  const origin=reverse?b:a, end=reverse?a:b;
  const width=Math.hypot(a[0]-d[0],a[1]-d[1]);
  const length=Math.hypot(end[0]-origin[0],end[1]-origin[1]);
  const e=(end[0]-origin[0])/length, n=(end[1]-origin[1])/length;
  const mid=reverse?c:d;
  const xy=(t,u)=>[(origin[0]+mid[0])/2+e*t-n*u,(origin[1]+mid[1])/2+n*t+e*u];
  const put=([t,u,z],tint)=>vertex(xy(t,u),datum+z,tint);
  function quad(a,b,c,d,tint,flip=false) {
    if (flip) [b,d]=[d,b];
    put(a,tint); put(b,tint); put(c,tint);
    put(a,tint); put(c,tint); put(d,tint);
  }
  function lid(t,r,u,v,z,color) {
    quad([t,u,z],[r,u,z],[r,v,z],[t,v,z],color);
  }
  function box(t,r,u,v,z,h,color,cap=color,under=null) {
    const p=xy(t,u),q=xy(r,u),s=xy(r,v),w=xy(t,v);
    const lo=datum+z,hi=datum+h;
    strip(p,q,lo,hi,color); strip(q,s,lo,hi,color);
    strip(s,w,lo,hi,color); strip(w,p,lo,hi,color);
    lid(t,r,u,v,h,cap);
    if (under) lid(t,r,v,u,z,under);
  }
  function cylinder(axis,start,end,x,y,r,color,count=12,cap=color) {
    const at=axis===0 ? (a,b,c)=>[a,b,c] :
      axis===1 ? (a,b,c)=>[c,a,b] : (a,b,c)=>[b,c,a];
    const rim=(a,i)=>at(a,x+r*Math.cos(i*tau/count),y+r*Math.sin(i*tau/count));
    for (let i=0;i<count;i++) {
      const p=rim(start,i),q=rim(start,i+1),s=rim(end,i+1),w=rim(end,i);
      quad(p,q,s,w,color);
      put(at(start,x,y),cap); put(q,cap); put(p,cap);
      put(at(end,x,y),cap); put(w,cap); put(s,cap);
    }
  }
  return {xy,quad,box,lid,cylinder,width,length,light};
}

// The 1904 context supplies the physical rail and tie section. Only the
// five display roads and their common lead come from the April 1933 plan.
function displayTracks(axis,light) {
  const {quad}=axis;
  const routes=[
    [[-1.65,-5.24],[165,-5.24],[195,-4.9],[219,-3.6],[242,-1.6],[259,1.3],[279,4.0]],
    [[-1.65,4.04],[164,4.04],[188,4.42],[211,4.55],[248,4.6],[279,4.0],[302,3.7]],
    [[-.5,8.93],[153,8.93],[177,8.31],[194,6.97],[211,4.55]],
    [[-.5,18.38],[140,18.38],[166,17.42],[182,16.5],[201,13.8],[219,8.47],[238,5.1],[248,4.6]],
    [[-.5,23.33],[138,23.33],[153,22.53],[165,20.8],[182,16.5]]
  ];
  // NBY 2791 shows a common bed. Span the outside shoulders at every
  // bend so neither a grass seam nor overlapping ballast follows a car.
  const marks=[...new Set(routes.flatMap(row=>row.map(([t])=>t)))].sort((a,b)=>a-b);
  const low=.093;
  let prev;
  for (const t of marks) {
    const centers=[];
    for (const route of routes) {
      if (t>route.at(-1)[0]) continue;
      const i=route.findIndex(([x])=>x>=t);
      if (!i) centers.push(route[0][1]);
      else {
        const [a,u]=route[i-1],[b,v]=route[i];
        centers.push(u+(v-u)*(t-a)/(b-a));
      }
    }
    const l=[t,Math.min(...centers)-1.62,low],r=[t,Math.max(...centers)+1.62,low];
    if (prev) quad(prev[0],l,r,prev[1],'#746f62');
    prev=[l,r];
  }
  for (const [index,route] of routes.entries()) {
    for (let i=1;i<route.length;i++) {
      const [a,u]=route[i-1],[b,v]=route[i];
      const z=railTop+.0008*index;
      const lane=(l,r,h,c)=>quad([a,u+l,h],[b,v+l,h],[b,v+r,h],[a,u+r,h],c);
      if (!light) {
        for (let t=a+.28;t<b-.12;t+=.53) {
          const y=u+(v-u)*(t-a)/(b-a);
          axis.lid(t-.1145,t+.1145,y-1.22,y+1.22,low+.02+.0008*index,timber);
        }
      }
      for (const side of [-1,1]) {
        const l=side*(1.435+.0651)/2-.03255,r=l+.0651;
        lane(l,r,z,steel);
        for (const x of [l,r]) {
          quad([a,u+x,z-.1318],[b,v+x,z-.1318],[b,v+x,z],[a,u+x,z],iron,x===r);
        }
      }
    }
  }
}

function sign(axis,word,light) {
  const shift=.47;
  const box=(t,r,u,v,z,h,color)=>axis.box(t,r,u+shift,v+shift,z-.16,h-.16,color);
  const cylinder=(ax,t,r,u,z,...args)=>axis.cylinder(ax,t,r,u+shift,z-.16,...args);
  const face={xy:(x,d)=>axis.xy(-d,shift-x)};
  const style={inlay:true,radius:.068,advance:.83,depth:.04};
  // The open screen and its two emblems are seen head-on in NBY 2768.
  for (const u of [-2,0,2]) box(.01,.1,u-.037,u+.037,4.77,6.68,iron);
  for (const z of [5.08,6.72]) box(-.014,.052,-3.83,3.83,z,z+.043,iron);
  for (const u of [-3.82,.05,3.82]) box(-.014,.055,u-.025,u+.025,5.08,6.75,iron);
  if (!light) {
    for (const slope of [-1,1]) {
      for (let x=-5.34;x<3.8;x+=.128) {
        const a=Math.max(x,-3.8), b=Math.min(x+1.6,3.8);
        const pt=(u,delta)=>[.025,shift+slope*(u+delta),4.95+u-x];
        axis.quad(pt(a,0),pt(a,-.009),pt(b,-.009),pt(b,0),'#87918c',slope<0);
      }
    }
  }
  const label=(text,u,y,h)=>word(face,text,u,y,h,'#243331',style);
  // The name boards are condensed. Space the visible edges of the
  // strokes, including the narrow I, across each half of the screen.
  const name=(text,start,z,length)=>{
    const bounds={B:[.09,.80],U:[.08,.82],R:[.08,.88],L:[.1,.8],I:[.45,.45],
      N:[.08,.82],G:[.04,.89],T:[.02,.88],O:[.025,.875],Y:[.02,.88],
      A:[.02,.88],S:[.09,.81],C:[.04,.78]};
    const h=.49,gap=.065;
    const glyphs=[...text].map(c=>c===' '?[0,.29]:bounds[c]);
    const advance=glyphs.map(([l,r])=>r-l+2*style.radius);
    const scale=(length-gap*(text.length-1))/advance.reduce((a,b)=>a+b,0);
    for (let i=0;i<text.length;i++) {
      const x0=start-(glyphs[i][0]-style.radius)*scale;
      word({xy:(x,d)=>face.xy(x0+x*scale/h,d)},text[i],0,z,h,'#243331',style);
      start+=advance[i]*scale+gap;
    }
  };
  label('THE',-3.64,6.19,.24);
  name('ROYAL SCOT',-3.67,5.46,3.51);
  label('THE',.18,6.19,.24);
  name('BURLINGTON',.17,5.46,3.49);
  cylinder(0,-.02,.042,2.09,7.17,.405,'#304443',light?12:22);
  cylinder(0,-.04,-.02,2.09,7.17,.323,ivory,light?12:22);
  cylinder(0,-.06,-.04,2.09,7.17,.26,'#304443',light?12:22);
  box(-.02,.042,-2.47,-1.49,6.76,7.48,iron);
  box(-.032,-.02,-2.42,-1.54,6.81,7.43,ivory);
  box(-.048,-.032,-2.39,-1.57,6.84,7.4,'#334239');
  if (!light) {
    word(face,'LMS',-2.238,6.944,.127,ivory,{...style,depth:.074});
    word(face,'BURLINGTON',1.62,6.98,.086,ivory,{...style,depth:.065});
    word(face,'ROUTE',1.79,6.8,.1,ivory,{...style,depth:.065});
  }
}

function shelter(part,datum,api,west,adjacent) {
  const {light,decks}=api;
  const axis=local(part,datum,api);
  const {length:l,width,box,quad}=axis;
  const r=width/2, h=part.height_m;
  box(0,l,-r,r,-.06,deck,'#a49781','#bdb5a6');
  decks.push({id:'travel_rail_exhibit_1933:'+(west?'west':'east'),
    kind:'step',pts:part.pts,y:datum+deck});
  box(0,l,-r,r,h-.22,h,part.wall,part.roof,'#404740');
  for (const side of [-1,1]) {
    const u=side*r;
    box(0,l,u-.065,u+.065,h-.07,h+.008,'#90918a');
    box(0,l,u-.08,u+.08,deck-.045,deck+.006,'#d7d0b9');
  }
  // Longitudinal bearers above the passenger lanes and folded eaves.
  // The centre lattice stays inside the original collision rectangle.
  for(const side of [-1,1]){
    const u=side*(r-.25);
    box(0,l,u-.065,u+.065,h-.37,h-.21,iron);
    box(0,l,u-.088,u+.088,h-.405,h-.366,steel);
    if(!light){
      const g=side*(r-.49);
      box(0,l,g-.042,g+.042,h-.215,h-.164,steel);
      for(let k=0;k<40;k++){
        const x=1+(l-2)*(k+.5)/40;
        box(x-.041,x+.041,Math.min(g,0),Math.max(g,0),h-.32,h-.21,'#616c65');
      }
    }
  }
  // Only the two narrow columns and their cross-braces interrupt the
  // platform. File the bents with the adjacent consist's continuous wall
  // loop so the canopy remains open ground on the map.
  api.walkEdges(adjacent,[...adjacent.pts,adjacent.pts[0]]);
  for (let i=0;i<=20;i++) {
    const t=1+(l-2)*i/20;
    const a=axis.xy(t-.095,-.315);
    api.walkEdges(adjacent,[a,axis.xy(t+.095,-.315),axis.xy(t+.095,.315),axis.xy(t-.095,.315),a]);
    box(t-.1,t+.1,-r+.19,r-.19,h-.41,h-.22,iron);
    for (const side of [-1,1]) {
      const u=side*.26;
      box(t-.095,t+.095,u-.055,u+.055,deck,h-.4,'#475350');
      if(!light){
        box(t-.097,t+.097,u-.057,u+.057,deck,deck+.09,steel);
        const a=side*.29,b=side*(r-.31);
        for(const x of [t-.056,t+.056]){
          quad([x,a,h-1.18],[x,b,h-.41],[x,b,h-.53],[x,a,h-1.30],iron,(x<t)===(side<0));
        }
        box(t-.098,t+.098,u-.058,u+.058,h-1.33,h-1.16,steel);
      }
      if (light && i!==0 && i!==20) continue;
      for (let j=0;j<4;j++) {
        const a=deck+j,b=a+1;
        const u0=side*.25,u1=-u0;
        for (const x of [t-.071,t+.071]) {
          quad([x,u0,a],[x,u0,a+.094],[x,u1,b],[x,u1,b-.094],iron,
            (x<t)===(side===1));
        }
      }
      if (!light && side===1) box(t-.12,t+.12,-.34,.34,h-.6,h-.4,'#727c74');
    }
  }
  // T-4638. Shaded lamps hung under the roof by the bents, over the boarding edges by turns.
  // No picture shows the sheds lit (L-1933-train-lamplight-4638).
  const lit=lampRow('travel_rail_exhibit_1933:'+(west?'west':'east')), hung=light?8:10;
  for (let i=0;i<hung;i++) {
    const t=1+(l-2)*(i+.5)/hung, u=(i%2?1:-1)*r*.56, n=light?6:12;
    if (!light) box(t-.012,t+.012,u-.012,u+.012,h-.6,h-.22,iron);
    axis.cylinder(2,h-.62,h-.55,t,u,.25,'#3f5b46',n);
    axis.cylinder(2,h-.8,h-.62,t,u,.12,'#f7edd2',n);
    lit(...axis.xy(t,u),{y:datum+h-.72,halo:1.05,s:1.25});
  }
  if (west) {
    sign(axis,signWriter(datum,api),light);
    box(.81,.91,-.32,.32,1.92,2.87,'#babab1');
    if (!light) {
      for (let i=0;i<7;i++) box(.79,.81,-.22,.22,2.11+.08*i,2.13+.08*i,iron);
    }
  }
  return axis;
}

// The three engines differ most at the nose. Model the visible features
// of the named pair in the close view. The south freight engine is generic.
// T-4885. A bar in a plane parallel to the rails. Keep thickness at both
// ends so a main rod or the pilot rail reads even from in front of the train.
function bar({quad},u,t,z,x,h,half,depth,tint) {
  const f=half/Math.hypot(h-z,x-t), a=(h-z)*f, b=(t-x)*f;
  const profile=[[t+a,z+b],[x+a,h+b],[x-a,h-b],[t-a,z-b]];
  const left=profile.map(([x,y])=>[x,u-depth,y]), right=profile.map(([x,y])=>[x,u+depth,y]);
  quad(...left,tint);
  quad(...right,tint,true);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    quad(left[i],right[i],right[j],left[j],tint);
  }
}

// Newberry 2768 and 2851. On the Scot the bell sits low, in front of
// the sloping plate. On No. 3000 it hangs over the smokebox. Flare, yoke
// and finish are estimates from the silhouettes.
function engineBell({quad,box,cylinder,light},t,z,foot) {
  const sides=light?8:12;
  const section=(i,r,h)=>[t+r*Math.cos(tau*i/sides),r*Math.sin(tau*i/sides),z+h];
  for(let i=0;i<sides;i++){
    const lip=section(i,.18,0),next=section(i+1,.18,0);
    quad(lip,next,section(i+1,.118,.083),section(i,.118,.083),brass);
    quad(section(i,.118,.083),section(i+1,.118,.083),
      section(i+1,.092,.268),section(i,.092,.268),brass);
  }
  cylinder(2,z-.014,z+.012,t,0,.187,brass,sides,iron);
  cylinder(2,z+.26,z+.335,t,0,.093,brass,sides);
  for(const u of [-.214,.214])box(t-.028,t+.028,u-.02,u+.02,foot,z+.337,iron);
  box(t-.032,t+.032,-.238,.238,z+.306,z+.35,iron);
}

function engine(axis,type,word,light) {
  const {xy,box,cylinder,quad}=axis;
  const british=type==='scot', freight=type==='freight';
  const body=british?livery.scot:black, r=british ? .93 : freight ? 1.17 : 1.2192;
  const center=british?2.57:2.82, nose=british ? .81 : 1.29;
  const cab=british?10.6:13.34, tail=cab+(british?2.72:3.29);
  const tender=british?20.37:freight?30.81:29.6;
  const hw=axis.width*.49, steps=light?12:22;
  const end={xy:(u,d)=>xy(nose-d,-u)};
  const letter=(text,x,h,size,depth,tint=ivory)=>{
    word(end,text,x,h,size,tint,{inlay:true,depth,advance:.89,
      glyphs:{3:[[[.08,.93],[.64,.97],[.83,.79],[.66,.55],[.35,.52],[.69,.49],[.84,.22],[.65,.04],[.09,.08]]]}});
  };
  const ring=(t,depth,rad,color)=>cylinder(0,t,t+depth,0,center,rad,color,steps);
  box(.58,tail,-.89,.89,.87,1.39,iron);
  ring(nose+.12,cab-nose,r,body);
  ring(nose,2,r+.018,black);
  ring(nose-.024,.04,r+.03,steel);
  ring(nose-.064,.044,r-.024,iron);
  ring(nose-.12,.06,r*.81,black);
  if (!light) {
    for (let t=nose+2;t<cab;t+=1.56) ring(t,.044,r+.015,iron);
    for (let i=0;i<14;i++) {
      const a=tau*i/14;
      cylinder(0,nose-.142,nose-.093,.77*r*Math.cos(a),center+.77*r*Math.sin(a),
        .024,steel,5);
    }
  }
  // Chimney, domes, running boards and cab lights.
  const top=center+r;
  cylinder(2,top-.12,top+.38,nose+.87,0,.29,iron,steps);
  cylinder(2,top+.33,top+.42,nose+.87,0,.35,black,steps);
  for (const t of [cab*.47,cab*.72]) {
    cylinder(2,top-.17,top+.35,t,0,.47,body,steps);
    cylinder(2,top+.35,top+.41,t,0,.4,iron,steps);
  }
  if (british) {
    // Newberry 2779: a cab with a rounded roof, not a flat lid.
    box(cab,tail,-hw,hw,1.33,3.27,body);
    const n=light?8:14, arch=(i,o=0)=>{
      const a=Math.PI*i/n;
      return [(hw+o)*Math.cos(a),3.27+(.56+o)*Math.sin(a)];
    };
    for (let i=0;i<n;i++) {
      const [u,h]=arch(i,.04),[v,k]=arch(i+1,.04);
      quad([cab-.12,u,h],[tail+.42,u,h],[tail+.42,v,k],[cab-.12,v,k],iron,true);
      quad([cab-.12,0,3.27],[cab-.12,u,h],[cab-.12,v,k],[cab-.12,0,3.27],body,true);
      quad([tail+.42,0,3.27],[tail+.42,u,h],[tail+.42,v,k],[tail+.42,0,3.27],black);
    }
  } else {
    box(cab,tail,-hw,hw,1.33,top+.22,body);
    box(cab-.14,tail+.14,-hw-.06,hw+.06,top+.22,top+.36,iron);
  }
  for (const s of [-1,1]) {
    const u=s*hw;
    if (type==='burlington') box(2.86,cab,s*1.48-.107,s*1.48+.107,1.91,2.027,iron,steel);
    else box(.7,cab,u-.12,u+.12,1.57,1.69,iron,steel);
    if (british) {
      for (const [a,b] of [[cab+.42,cab+1.07],[cab+1.5,cab+2.42]]) {
        box(a-.05,b+.05,u-.02,u+.02,2.5,3.22,brass);
        box(a,b,u-.03,u+.03,2.55,3.17,'#23292b');
      }
      lined(axis,s,hw,cab+.16,tail-.16,1.47,2.4);
      sideWord(axis,word,s,hw,(cab+tail)/2,'6100',1.67,.5,1.62);
      sideWord(axis,word,s,hw,(tail+tender)/2,'L M S',1.72,.52,2.9);
      lined(axis,s,hw,tail+.26,tender-.18,1.24,2.52);
      lined(axis,s,hw,cab-.02,cab+.01,1.34,3.25);
      // The curved splashers over the coupled wheels; the middle one
      // carries the name.
      for (const t of [5.24,7.36,9.48]) {
        const n=light?6:12, lo=.44;
        const p=i=>{const a=lo+(Math.PI-2*lo)*i/n;return [t-1.08*Math.cos(a),1.235+1.08*Math.sin(a)];};
        for (let i=0;i<n;i++) {
          const [a,h]=p(i),[b,k]=p(i+1),v=s*1.17;
          quad([a,s*.85,h],[b,s*.85,k],[b,v,k],[a,v,h],body,s<0);
          quad([a,v,1.69],[b,v,1.69],[b,v,k],[a,v,h],body,s>0);
          quad([a,v+s*.005,h-.05],[b,v+s*.005,k-.05],[b,v+s*.005,k-.02],[a,v+s*.005,h-.02],gilt,s>0);
        }
      }
      box(6.74,7.98,s*1.17-.03,s*1.17+.03,1.93,2.13,black);
      sideWord(axis,word,s,1.2,7.36,'ROYAL SCOT',1.975,.11,1.08);
    } else {
      box(cab+.38,tail-.37,u-.022,u+.022,2.31,top-.06,'#23292b');
      for (const x of [cab+.38,cab+1.42,tail-.42]) box(x-.04,x+.04,u-.037,u+.037,2.27,top-.02,iron);
      box(cab+.34,tail-.33,u-.05,u+.05,2.25,2.31,steel);
      if (!freight) sideWord(axis,word,s,hw,(cab+tail)/2,'3000',1.62,.36,1.42,ivory);
      sideWord(axis,word,s,hw,(tail+tender)/2,freight?'DELAWARE AND HUDSON':'BURLINGTON',1.92,.46,freight?9.4:6.2,ivory);
    }
    if (!light) {
      cylinder(0,nose+.33,cab+.3,s*r,center+.37,.036,steel,6);
      cylinder(0,nose+.5,cab,s*(r+.08),center-.15,.065,iron,6);
      box(2.15,3.68,u-.13,u+.13,.73,1.49,iron);
      const piston=s*(hw-.24);
      cylinder(0,1.88,2.55,piston,1.04,.35,iron,14,steel);
      if (type==='burlington') {
        cylinder(0,1.854,1.89,piston,1.04,.294,steel,14,'#949c9a');
        cylinder(0,1.784,1.857,piston,1.04,.081,iron,8);
        cylinder(0,1.84,3.02,piston,1.704,.27,iron,14,nickel);
        cylinder(0,1.774,1.847,piston,1.704,.063,iron,8);
      }
    }
    if (!freight) {
      // Keep a cylinder at the forward end of the piston rod in Light too.
      if(light) {
        const piston=s*(hw-.24);
        cylinder(0,1.88,2.55,piston,1.04,.35,iron,8,steel);
        if(!british)cylinder(0,1.84,3.02,piston,1.704,.27,iron,8,nickel);
      }
      // The small paired lights sit on brackets outside the smokebox ring.
      const marker=s*(r*.84), level=center+r*.77;
      box(nose-.11,nose+.08,marker-.048,marker+.048,level-.21,level,iron);
      cylinder(0,nose-.197,nose+.05,marker,level,.078,iron,8);
      cylinder(0,nose-.206,nose-.194,marker,level,.046,steel,8,ivory);
    }
    if (british) {
      box(nose-.14,nose+2.65,u-.03,u+.03,1.63,3.13,iron);
      if (!light) {
        cylinder(1,u-.034,u+.034,3.05,nose+.44,.4,iron,16);
        box(nose+.46,nose+2.65,u-.027,u+.027,3.09,3.45,iron);
        box(1.6,2.36,u-.047,u+.047,1.48,1.75,steel);
        cylinder(0,.62,.96,s*1.13,1.48,.095,iron,12,ivory);
      }
      cylinder(0,.01,.53,s*.87,1.12,.077,iron,8);
      cylinder(0,0,.098,s*.87,1.12,.201,steel,steps);
    } else {
      if (freight) {
        const a=s*1.19,b=s*1.32;
        quad([.34,a,.86],[.34,b,.86],[1.9,b,3.59],[1.9,a,3.59],steel,s>0);
        if (!light) for (let i=0;i<7;i++) {
          const t=.41+i*.128,z=.89+i*.225;
          box(t,t+.085,s*1.16-.16,s*1.16+.16,z,z+.041,steel);
        }
      } else {
        // NBY 2768: open stair, pipe handrail with two bends and
        // the return along the lower edge of the running board.
        const u=1.34*s;
        for(const y of [u,u-.30*s])bar(axis,y,.42,1.13,1.58,2.46,.029,.022,iron);
        for(let i=1;i<=4;i++){
          const t=.42+i*.29,h=1.13+i*.3325;
          box(t-.118,t+.06,s*1.19-.168,s*1.19+.168,h-.038,h,steel);
        }
        box(1.56,1.62,u-.021,u+.021,2.42,3.21,iron);
        box(.40,.44,u-.021,u+.021,1.16,1.99,iron);
        bar(axis,u,.42,1.98,1.59,3.19,.02,.021,iron);
        bar(axis,u,1.59,2.46,3.14,1.97,.034,.034,iron);
        if(!light){
          bar(axis,u,1.59,3.19,2.91,2.63,.021,.021,iron);
          box(2.89,2.93,u-.022,u+.022,1.96,2.65,iron);
          for (const x of [4.74,7.18,9.62,12.06])
            box(x-.055,x+.055,Math.min(u,s*1.16),Math.max(u,s*1.16),1.32,1.92,iron);
        }
      }
      if (!light) {
        cylinder(0,.27,1.68,s*1.02,.86,.195,iron,10,steel);
        for (const z of [1.37,1.49,1.61]) cylinder(0,2.36,11.9,s*1.19,z,.039,steel,6);
        box(1.14,1.24,s*1.1-.052,s*1.1+.052,1.31,3.09,iron);
      }
    }
  }
  if (british) {
    box(.34,.66,-1.26,1.26,.96,1.34,'#983d31');
    box(nose-.17,nose-.12,-.61,.61,2.5,2.68,iron);
    letter('THE ROYAL SCOT',-.56,2.542,.091,.177);
    for (const h of [2.24,2.84]) box(nose-.167,nose-.13,.09,.76,h,h+.045,steel);
    engineBell(axis,.401,1.43,1.31);
    box(.52,.83,-.245,.245,3.41,3.56,iron);
    if (!light) {
      for (const s of [-1,1]) {
        bar(axis,s*.63,.42,1.3,.97,1.88,.027,.021,steel);
        cylinder(0,.28,.5,s*1.1,1.406,.07,iron,8,steel);
      }
      box(.03,.47,-.08,.08,.83,1.03,steel);
      for (const s of [-1,1]) box(.31,.61,s*1.08-.035,s*1.08+.035,1.25,1.7,iron);
    }
  } else {
    box(.21,.7,-1.43,1.43,.8,1.2,black);
    box(.78,1.89,-.51,.51,1.16,1.77,black);
    for (let j=-8;j<=8;j++) {
      const u=j*.16;
      quad([.035,u,.3],[.035,u-.052,.3],[.54,u-.052,.88],[.54,u,.88],iron);
    }
    box(.015,.18,-1.38,1.38,.26,.35,steel);
    if (!freight) {
      for (const s of [-1,1]) {
        box(.09,.52,s*.98-.21,s*.98+.21,.91,1.13,iron);
        cylinder(0,.06,.252,s*.98,1.025,.094,steel,10);
      }
      // NBY 2837 and 2851 resolve the lamp on its central bracket,
      // the plate below it and a number on each side of the housing.
      box(nose-.704,nose-.117,-.247,.247,2.54,2.765,steel);
      box(nose-.717,nose-.704,-.234,.234,2.556,2.749,black);
      letter('3000',-.216,2.591,.122,.727);
      for (const s of [-1,1]) {
        const u=.216*s;
        box(nose-.64,nose-.15,u-.019,u+.019,2.904,3.097,iron);
        const side={xy:(x,d)=>xy(nose-.395-s*x,u+s*d)};
        word(side,'3000',-.216,2.94,.122,ivory,{inlay:true,depth:.028,advance:.89,
          glyphs:{3:[[[.08,.93],[.64,.97],[.83,.79],[.66,.55],[.35,.52],[.69,.49],[.84,.22],[.65,.04],[.09,.08]]]}});
      }
      box(nose-.23,nose-.11,-.34,.34,1.9,2.43,ivory);
      box(nose-.24,nose-.23,-.31,.31,1.94,2.39,'#343b3a');
      letter('BURLINGTON',-.28,2.2,.063,.245);
      letter('ROUTE',-.184,2.058,.08,.245);
      engineBell(axis,nose+.14,4.082,3.91);
    }
  }
  const lamp=british?3.61:3.01;
  const extension=type==='burlington' ? .72 : .34, offset=freight ? -.46 : 0;
  cylinder(0,nose-extension,nose+.07,offset,lamp,.211,iron,steps);
  cylinder(0,nose-extension-.03,nose-extension+.005,offset,lamp,.161,steel,steps,ivory);
  box(.12,.58,-.12,.12,.65,1.11,iron);

  // Separate driving wheels, coupling rod, leading bogie and coal tender.
  const wheelIron='#474f51';
  const drivers=freight?[5.8,7.68,9.56,11.44]:british?[5.24,7.36,9.48]:[6.44,8.56,10.68];
  const radius=freight ? .89 : british ? .99 : .9906;
  const wheels=(t,r,drive=false)=>{
    for (const s of [-1,1]) {
      const u=.75*s,z=railTop+r;
      cylinder(1,u-.092,u+.092,z,t,r,steel,drive?steps:light?10:16,wheelIron);
      if (drive && !freight) {
        // NBY 2768 catches a bright steel tyre around each dark wheel.
        const rim=(i,d)=>[t+d*Math.cos(i*tau/steps),u+s*.102,z+d*Math.sin(i*tau/steps)];
        for(let i=0;i<steps;i++)
          quad(rim(i,r),rim(i+1,r),rim(i+1,r-.048),rim(i,r-.048),nickel,s>0);
      }
      if (!light && drive) {
        for (let j=0;j<9;j++) {
          const angle=j*Math.PI/9;
          const pt=(a,b)=>[t+a*Math.cos(angle)-b*Math.sin(angle),u+.096*s,
            z+a*Math.sin(angle)+b*Math.cos(angle)];
          quad(pt(-r,.028),pt(r,.028),pt(r,-.028),pt(-r,-.028),steel,s<0);
        }
        cylinder(1,u-.13,u+.13,z,t,.15,steel,10);
      }
    }
  };
  for (const t of drivers) wheels(t,radius,true);
  for (const t of [2.35,3.66]) wheels(t,.51);
  if (!british) for (const t of [13.27,14.74]) wheels(t,.59);
  for (const s of [-1,1]) {
    if(!freight) {
      // Offset crank pins, one-quarter turn apart. The main rod connects
      // the crosshead to the middle driver outside the coupled wheels.
      // The exact resting angles on July 1 are unknown.
      const dx=s>0 ? .21 : -.29, z=railTop+radius-(s>0 ? .29 : .21);
      const pin=(x,u,r,color)=>cylinder(1,Math.min(s*.82,s*u),Math.max(s*.82,s*u),z,x,r,color,light?8:12,steel);
      for(const t of drivers)pin(t+dx,1.101,.134,iron);
      box(drivers[0]+dx,drivers[2]+dx,s*1.01-.054,s*1.01+.054,z-.053,z+.053,steel);
      const cross=british?3.83:4.34,u=s*1.17;
      box(2.41,cross,u-.046,u+.046,.99,1.09,steel);
      box(cross-.19,cross+.18,u-.09,u+.09,.91,1.17,iron);
      bar(axis,u,cross,1.04,drivers[1]+dx,z,.073,.05,nickel);
      pin(drivers[1]+dx,1.254,.109,steel);
      if(!light) {
        cylinder(1,u-.11,u+.11,1.04,cross,.081,steel,10,nickel);
        const boss=drivers[1]+dx;
        cylinder(1,u-.071,u+.071,z,boss,.161,iron,12,steel);
        bar(axis,s*1.26,drivers[1]+dx,z,drivers[1]-.08,1.3,.043,.033,steel);
        bar(axis,s*1.3,cross-.26,1.52,drivers[1]-.08,1.3,.03,.03,steel);
        bar(axis,s*1.3,cross,1.04,cross-.26,1.52,.031,.03,iron);
      }
      continue;
    }
    for (const t of drivers) cylinder(1,s*.84-.24,s*.84+.24,.95,t,.099,steel,8);
    box(drivers[0],drivers.at(-1),s*1.03-.055,s*1.03+.055,.89,1.01,steel);
    box(2.21,drivers[1],s*1.17-.05,s*1.17+.05,1.02,1.125,nickel);
  }
  box(tail+.08,tender,-hw,hw,1.08,3.16,freight?livery.freight:body,black);
  coal(axis,tail+.37,tender-2.1,hw-.2,3.17,light);
  for (const s of [-1,1]) box(tail+.2,tender,s*(hw-.05)-.05,s*(hw-.05)+.05,3.16,3.38,body,iron);
  for (const t of [tail+.8,tail+2.15,tender-2.15,tender-.8]) wheels(t,.48);
  return tender+.15;
}

// Heavyweight cars. The guide specifies the Burlington consist and shows
// paired lights in the Mexican dining saloon. Sash divisions, running gear
// and roof sections are interpretations from comparable surviving stock.
function coaches(axis,start,part,count,api,type,word,datum) {
  const {light}=api, clear=api.glazing && local(part,datum,api.glazing);
  const {box,quad,lid,cylinder,width,length}=axis;
  const pitch=(length-start)/count, w=width*.48;
  const top=Math.min(4.2,part.height_m), body=livery[type]??part.wall;
  const scot=type==='scot', eave=top-.45;
  // LMS arc roof and the two shoulders of the American clerestory.
  const profile=scot ? [[w,eave],[w-.14,top-.21],[w*.55,top-.055],[0,top]]
    : [[w,eave],[w-.1,eave+.115],[w-.49,eave+.165],
      [w-.53,top-.125],[w-.68,top-.03],[0,top]];
  for (let i=0;i<count;i++) {
    const a=start+pitch*i,b=a+pitch-.28, mid=(a+b)/2;
    const mail=type==='burlington' && !i;
    const paired=type==='mexican' || (type==='burlington' && i>=2 && i<=4);
    const bays=scot?8:paired?7:12;
    lid(a,b,w,-w,1.06,black);
    if (i<count-1) box(b,b+.28,-.6,.6,1.22,3.46,black);
    for (const s of [-1,1]) {
      for (let j=1;j<profile.length;j++) {
        const [u,z]=profile[j-1],[v,h]=profile[j];
        quad([a,s*u,z],[b,s*u,z],[b,s*v,h],[a,s*v,h],
          !scot && j===3?black:part.roof,s>0);
        for (const t of [a,b]) {
          quad([t,s*u,1.06],[t,s*v,1.06],[t,s*v,h],[t,s*u,z],
            body,(t===a)!==(s>0));
        }
      }
      // Partition a single exterior into jambs, glazing and lining.
      // No glass or trim is drawn over a second sheet of bodywork.
      const side=(t,r,z,h,tint,d=w,topD=d)=>quad([t,s*d,z],[r,s*d,z],
        [r,s*topD,h],[t,s*topD,h],tint,s>0);
      function sash(t,r,z,h,index) {
        if (light && index<0) return side(t,r,z,h,glass);
        // T-4603. The sash is open to the car behind it. A roller blind is
        // drawn to its own height in about half of them.
        const f=light ? .001 : .052,d=light ? w-.004 : w-.056;
        if (!light) {
          const rim=(u,inset)=>[[t+inset,s*u,z+inset],[r-inset,s*u,z+inset],
            [r-inset,s*u,h-inset],[t+inset,s*u,h-inset]];
          const outer=rim(w,0),inner=rim(d,f);
          for (let k=0;k<4;k++) {
            const next=(k+1)%4;
            quad(outer[k],outer[next],inner[next],inner[k],k===0?'#897f66':'#6a563f',s>0);
          }
        }
        if (index<0) return side(t+f,r-f,z+f,h-f,glass,d);
        const drop=mail ? 0 : [0,.18,.42,0,.3,0,.62,.18][(index*5+3*i+(s>0?2:0))%8];
        if (drop) {
          side(t+f,r-f,h-f-drop,h-f,shade,d);
          quad([t+f,s*d,h-f-drop],[r-f,s*d,h-f-drop],[r-f,s*d,h-f],[t+f,s*d,h-f],shade,s<0);
        }
        // The meeting rail of the two sashes, and its brass lifts.
        const y=scot ? h-.3 : z+.66*(h-z);
        side(t+f,r-f,y-.022,y+.022,scot?body:mahogany,d+.004);
      }
      // The post office has broad blank end panels, inset doors and a
      // group of three lights by the mail catcher (compare CB&Q 1926).
      const l=a+(mail?5.25:1.36),r=b-(mail?5.25:1.36),z=2.035,h=3.085;
      side(a,b,1.06,1.225,truck);
      side(l,r,1.225,1.91,body);
      side(l,r,1.91,1.944,brass);
      if (light) side(l,r,1.944,z,body);
      else {
        // Fold the belt rail outward below the windows. Close its two
        // ends where the passenger steps or mail doors interrupt it.
        const edge=w+.038;
        side(l,r,1.944,1.966,iron,w,edge);
        side(l,r,1.966,2.003,body,edge);
        side(l,r,2.003,z,'#74766a',edge,w);
        for (const t of [l,r]) {
          quad([t,s*w,1.944],[t,s*edge,1.966],[t,s*edge,2.003],[t,s*w,z],iron,
            (t===l)===(s>0));
        }
      }
      side(l,r,h,eave-.11,body);
      side(a,b,eave-.11,eave-.08,scot?brass:iron);
      side(a,b,eave-.08,eave,body);
      const span=(r-l)/bays;
      const inner=light ? w-.005 : w-.09;
      const lining=(t,r,z,h,tint)=>quad([t,s*inner,z],[r,s*inner,z],
        [r,s*inner,h],[t,s*inner,h],tint,s<0);
      const pier=(t,r)=>{ side(t,r,z,h,body); lining(t,r,z,h,mahogany); };
      lining(l,r,1.225,z,mahogany); lining(l,r,h,eave,ceiling);
      if (clear) clear.quad([l,s*(w-.012),z],[r,s*(w-.012),z],[r,s*(w-.012),h],[l,s*(w-.012),h],0,s>0);
      let cursor=l;
      for (let j=0;j<(mail?3:bays);j++) {
        const margin=scot ? .38 : paired ? .29 : .24;
        const p=mail?l+.24+j*1.08:l+j*span+margin;
        const q=mail?p+.74:l+(j+1)*span-margin;
        pier(cursor,p);
        cursor=q;
        if (paired) {
          const c=(p+q)/2;
          sash(p,c-.048,z,h,2*j);
          pier(c-.048,c+.048);
          sash(c+.048,q,z,h,2*j+1);
        } else sash(p,q,z,h,j);
      }
      pier(cursor,r);
      const wide=r-l, cars={burlington:mail?'RAILWAY POST OFFICE':'BURLINGTON ROUTE',
        capitol:'BALTIMORE AND OHIO',mexican:'NACIONALES DE MEXICO'};
      if (scot) {
        // Newberry 2779: the first carriage is lined out in panels.
        lined(axis,s,w,l+.05,r-.05,1.3,1.86);
        lined(axis,s,w,l+.05,r-.05,h+.05,eave-.15);
        sideWord(axis,word,s,w,mid,'L M S',1.45,.27,1.5);
      } else {
        sideWord(axis,word,s,w,mid,cars[type],h+.15,.24,Math.min(wide*.5,mail?3.9:6.2));
        side(l,r,1.27,1.292,gilt,w+.004);
        if (mail) sideWord(axis,word,s,w,mid,'BURLINGTON ROUTE',1.5,.22,3.6);
      }
      if (mail) {
        side(a,l-1.36,1.225,eave-.11,body);
        side(r+1.36,b,1.225,eave-.11,body);
      }
      // Glazed vestibule doors, grab irons and a threshold at each end.
      for (const t of [l-1.36,r]) {
        const p=t+.245,q=t+1.115;
        side(t,p,1.225,eave-.11,body);
        side(q,t+1.36,1.225,eave-.11,body);
        side(p,q,1.225,z,iron);
        sash(p,q,z,h,-1);
        side(p,q,h,eave-.11,iron);
        if (light) continue;
        const u=s*(w+.018);
        box(p-.11,p-.075,u-.023,u+.023,1.46,2.42,steel);
        box(p-.035,q+.035,u-.029,u+.029,1.215,1.27,steel);
        if (mail) {
          const v=s*(w-.086);
          for (const x of [p,q]) box(x-.022,x+.022,v-.026,v+.026,.64,1.08,iron);
          for (const y of [.64,.86]) box(p,q,v-.092,v+.092,y,y+.05,iron,steel);
          if (t<l) {
            box(p-.36,q+.41,u-.022,u+.022,1.994,2.043,steel);
            const brace=(x,y)=>[x,u,y];
            quad(brace(p-.22,2),brace(q+.3,1.39),brace(q+.3,1.44),brace(p-.22,2.05),steel,s>0);
          }
        }
      }
    }

    // The room behind the glass: floor, pale ceiling, end bulkheads, seats
    // back to back along the aisle and a row of ceiling lamps.
    const l=a+(mail?5.25:1.36), r=b-(mail?5.25:1.36), sky=eave-.02;
    lid(l,r,-w,w,1.24,'#8e7a68');
    lid(l,r,w,-w,sky,ceiling);
    quad([l,-w,1.24],[l,w,1.24],[l,w,sky],[l,-w,sky],mahogany);
    quad([r,-w,1.24],[r,w,1.24],[r,w,sky],[r,-w,sky],mahogany,true);
    if (!mail) {
      const rows=light ? 8 : 15, cloth=plush[scot||type==='mexican' ? 1 : 0];
      for (let j=0;j<rows;j++) {
        const t=l+(r-l)*(j+.5)/rows;
        for (const s of [-1,1]) {
          const p=s*.36,q=s*(w-.13),hi=2.44,x=t+.13;
          quad([t,p,1.6],[t,q,1.6],[t,q,hi],[t,p,hi],cloth,s>0);
          quad([x,p,1.6],[x,q,1.6],[x,q,hi],[x,p,hi],cloth,s<0);
          quad([t,p,hi],[x,p,hi],[x,q,hi],[t,q,hi],'#ece2c8',s<0);
        }
      }
      for (let j=0;j<(light?3:6);j++) {
        const t=l+(r-l)*(j+.5)/(light?3:6);
        if (light) lid(t-.2,t+.2,.2,-.2,sky-.05,'#f7edd2');
        else cylinder(2,sky-.2,sky-.03,t,0,.17,'#f7edd2',10);
      }
    } else for (const s of [-1,1]) box(l+.3,r-.3,s*.75-.3,s*.75+.3,1.24,2.4,'#8a7a5e');
    // Roof ventilators: Newberry 2779 has them along the British roof.
    for (let j=0;j<(light?4:7);j++) {
      const t=a+(b-a)*(j+.5)/(light?4:7);
      if (light) box(t-.13,t+.13,-.08,.08,top-.02,top+.13,part.roof);
      else cylinder(0,t-.13,t+.13,0,top+.05,.085,part.roof,8);
    }

    // The end a visitor meets first: a vestibule door in its frame, two end
    // lights, hand rails and a pair of marker lamps.
    for (const [t,out,open] of [[a,-1,!start && !i],[b,1,i===count-1]]) {
      if (!open) continue;
      const slab=(d,...rest)=>box(Math.min(t,t+out*d),Math.max(t,t+out*d),...rest);
      slab(.09,-.52,.52,1.2,3.34,truck);
      slab(.11,-.38,.38,1.26,3.2,body);
      slab(.125,-.27,.27,2.2,3.02,'#23292b');
      for (const s of [-1,1]) {
        slab(.02,s*.95-.23,s*.95+.23,2.2,3.0,'#23292b');
        slab(.05,s*.62-.02,s*.62+.02,1.5,2.9,steel);
        slab(.16,s*1.12-.07,s*1.12+.07,3.12,3.3,brass);
      }
      slab(.03,-w+.06,w-.06,1.3,1.34,gilt);
    }

    // A low center sill, hangers, equipment chests and a brake reservoir.
    box(a+.25,b-.25,-.4,.4,.805,1.06,black,black,black);
    box(mid-2.25,mid+.12,-1.04,1.04,.502,1.06,truck,black,black);
    if (!light) {
      for (const u of [-.71,.71]) cylinder(0,mid+.34,mid+2.2,u,.779,.233,truck,12,iron);
      for (const t of [mid-2.04,mid-.16]) box(t,t+.068,-1.09,1.09,.47,1.06,black);
    }
    for (const t of [a+2.82,b-2.82]) {
      const axles=scot?[t-1.07,t+1.07]:[t-1.24,t,t+1.24];
      box(t-1.46,t+1.46,-1.02,1.02,.832,1.06,iron,black,black);
      const reach=axles.at(-1)-t+.3;
      for (const s of [-1,1]) {
        const u=.75*s, v=s*1.02, n=light?10:16, z=railTop+.42;
        for (const x of axles) {
          // The tread and the face a visitor sees; nothing turns inward.
          const rim=(i,d,r=.42)=>[x+r*Math.cos(tau*i/n),u+s*d,z+r*Math.sin(tau*i/n)];
          for (let i=0;i<n;i++) {
            quad(rim(i,-.07),rim(i,.07),rim(i+1,.07),rim(i+1,-.07),'#7d898c',s>0);
            if (i%2) quad([x,u+s*.07,z],rim(i+1,.07),rim(i,.07),rim(i-1,.07),truck,s<0);
            if (!light) quad(rim(i,.074,.42),rim(i+1,.074,.42),rim(i+1,.074,.36),rim(i,.074,.36),'#8e9a9c',s>0);
          }
          if (light) quad([x-.14,v+s*.08,.56],[x+.14,v+s*.08,.56],[x+.14,v+s*.08,.8],[x-.14,v+s*.08,.8],journal,s>0);
          else box(x-.14,x+.14,v-.12,v+.12,.56,.8,journal,truck);
          if (!light) cylinder(1,Math.min(v+s*.12,v+s*.16),Math.max(v+s*.12,v+s*.16),.68,x,.085,truck,8,steel);
        }
        // Pedestal frame, dropped equaliser and the spring between.
        box(t-reach,t+reach,v-.06,v+.06,.79,.9,truck,truck,black);
        const mids=axles.length>2 ? [t-.62,t+.62] : [t];
        for (const x of mids) {
          box(x-.3,x+.3,v-.05,v+.05,.5,.59,journal,truck,black);
          if (!light) for (const y of [.6,.66,.72]) box(x-.17,x+.17,v-.075,v+.075,y,y+.045,truck);
        }
      }
    }
  }
}

// NBY 2768 shows steps under the canopy and a braced walk outside the
// British train. Model access at both ends, leaving a continuous clear aisle.
function boarding(axis,datum,{decks,light},outside) {
  const start=outside ? 14 : 4.6, stop=outside ? 159 : 164;
  const u=outside ? 5.53 : -2.34, v=u+1.22;
  const {box,xy,quad}=axis;
  const rise=outside ? 1.33 : 1.36;
  const base=outside ? 0 : deck;
  const count=9, run=.32, lo=start+run*count, hi=stop-run*count;
  const prefix='travel_rail_exhibit_1933:'+(outside?'outer':'inner');
  function floor(a,b,height,i) {
    const pts=[xy(a,u),xy(b,u),xy(b,v),xy(a,v)];
    decks.push({id:prefix+':'+i,kind:'step',pts,y:datum+height});
    box(a,b,u,v,base-.012,height,'#4a5350','#bcb8ab');
  }
  floor(lo,hi,rise,'walk');
  for (let i=0;i<count;i++) {
    const z=base+(rise-base)*(i+1)/count;
    const a=start+i*run, b=stop-i*run;
    floor(a,a+run,z,'n'+i);
    floor(b-run,b,z,'s'+i);
  }
  const edge=outside ? v : u;
  for (const z of [rise+.48,rise+.96]) box(lo,hi,edge-.024,edge+.024,z,z+.045,steel);
  const spans=Math.ceil((hi-lo)/3.5);
  for (let i=0;i<=spans;i++) {
    const t=lo+i*(hi-lo)/spans;
    box(t-.035,t+.035,edge-.03,edge+.03,rise,rise+.99,steel);
    if (light || !outside || i===spans) continue;
    const next=lo+(i+1)*(hi-lo)/spans;
    for (const [a,b] of [[.14,rise-.15],[rise-.15,.14]]) {
      quad([t,v+.012,a],[t,v+.012,a+.073],[next,v+.012,b+.073],[next,v+.012,b],steel);
    }
  }
}

// NBY 2837 and 2851 show hard standing between the two pilots and
// the stairs. The first three ENU points are the outer brick edge of
// the Transport hall approach, copied from the baked 1933 walks.
function burlingtonApron(west,spur,datum,{slab,strip},a,b) {
  const {xy,quad}=spur;
  // T-4719: laid a centimetre under the walks' top. At 9.3 cm the apron stood 1.1 cm over the walk to
  // the stairs that it overlaps, with no pull in the depth buffer against the walk's -2: it was drawn
  // over the walk's end and edging only within some 2 m to 12 m of the eye. Under it, the walk and its
  // brick edge are drawn at every distance, as the note below means them to be.
  const z=WALK_LIFT-.01, top=datum+z, stone='#746f62', paving='#a49781';
  const near=west.xy(3.03+a,-6.86),far=west.xy(3.03+b,-6.86);
  const {inside,out,start}=burlingtonGallery;
  const corner=xy(a,inside);
  slab([corner,xy(b,inside),far,near],top,stone);
  const approach=[
    [2526.07,-5820.34],[2527.35,-5829.49],[2527.59,-5829.42],
    west.xy(-1.65,-3.61276205),west.xy(-1.65,-6.86),near,corner,
    xy(a,out),west.xy(-1.5,-12.1),
    // End beneath the curved tan walk. The old corner crossed the brick
    // border and left a detached triangle in the grass to the west.
    west.xy(-11.744,-7.5)
  ];
  slab(approach,top,paving);
  // Return the exposed edges to grade without any paving under the
  // existing walk. Fall gently to the first lettered stair riser.
  const lip=(p,q)=>strip(q,p,datum-.01,top,paving);
  for (const i of [0,1,2,7,8,9]) lip(approach[i],approach[(i+1)%approach.length]);
  quad([a,out,z],[start,out,.012],[start,inside,.012],[a,inside,z],paving);
  quad([a,out,-.01],[start,out,-.01],[start,out,.012],[a,out,z],paving);
  strip(corner,xy(start,inside),datum-.01,top,stone);
}

const burlingtonGallery={out:-3.68,inside:-1.48,start:3.62};

// NBY 2837 and 2851 show the short display alongside No. 3000. The
// No. 35 column on NBY 417693 records 55 feet including the tender.
function burlingtonDisplay(part,datum,api,word,west) {
  const {light}=api;
  const axis=local(part,datum,api);
  const {xy,box,lid,quad,cylinder,length}=axis;
  const body=part.wall, roof=part.roof, trim='#a7814a', steps=light?12:24;
  const glyphs={
    3:[[[.08,.93],[.64,.97],[.83,.79],[.66,.55],[.35,.52],[.69,.49],[.84,.22],[.65,.04],[.09,.08]]],
    5:[[[.81,.96],[.16,.96],[.12,.5],[.58,.56],[.8,.43],[.83,.2],[.65,.04],[.14,.04],[.05,.12]]],
    X:[[[.05,.97],[.85,.03]],[[.05,.03],[.85,.97]]]
  };
  function label(text,t,u,z,size,color=ivory,side=0) {
    const face={xy:(x,d)=>side?xy(t-side*x,u+side*d):xy(t-d,u-x)};
    word(face,text,-size*(text.length*.97-.07)/2,z,size,color,
      {inlay:true,advance:.97,depth:.008,glyphs});
  }

  const a=-.36,b=length+.45;
  burlingtonApron(west,axis,datum,api,a,b);
  if (!light) for (let t=a+.2;t<b-.1;t+=.53) lid(t-.1145,t+.1145,-1.22,1.22,.113,timber);
  for (const u of [-.75005,.75005]) box(a,b,u-.03255,u+.03255,.1132,railTop,iron,steel);

  function cone(t,z,h,r,R,tint) {
    const at=(i,d,y)=>[t+d*Math.cos(tau*i/steps),d*Math.sin(tau*i/steps),y];
    for (let i=0;i<steps;i++) quad(at(i,r,z),at(i+1,r,z),at(i+1,R,h),at(i,R,h),tint);
  }
  const nose=3.95,z=1.965,r=13*.3048/6;
  const disc=(t,h,radius,paint,face=paint)=>cylinder(0,t,t+h,0,z,radius,paint,steps,face);
  box(1.58,12.2,-.57,.57,.87,1.44,black);
  disc(nose+.12,5.85,r,body);
  disc(nose+.01,.81,r+.02,iron);
  disc(nose-.014,.038,r+.029,'#575d59');
  disc(nose-.056,.045,r-.025,iron);
  disc(nose-.092,.04,r*.685,body);
  disc(nose-.12,.034,.219,trim);
  disc(nose-.142,.023,.187,black);
  label('35',nose-.142,0,z-.058,.118);
  if (!light) {
    for (const t of [5,6.54,8.02,9.37]) disc(t,.053,r+.016,black);
    for (let i=0;i<12;i++) {
      const theta=tau*i/12;
      cylinder(0,nose-.14,nose-.05,.47*Math.cos(theta),z+.47*Math.sin(theta),.027,steel,6);
    }
  }
  const stack=4.77;
  cylinder(2,2.53,3.74,stack,0,.179,black,steps);
  cylinder(2,3.66,3.78,stack,0,.205,iron,steps);
  cone(stack,3.78,4.355,.2,.602,black);
  cylinder(2,4.355,4.405,stack,0,.618,iron,steps);
  cone(stack,4.405,4.617,.583,.531,iron);
  cylinder(2,4.617,4.63,stack,0,.534,iron,steps,black);
  for (const t of [7.34,9.18]) {
    const h=t===7.34?3.04:3.28;
    cylinder(2,2.49,h,t,0,.35,body,steps);
    cylinder(2,h-.09,h,t,0,.388,trim,steps);
    cone(t,h,h+.085,.348,.205,iron);
    cylinder(2,h+.085,h+.11,t,0,.21,black,steps);
  }
  cylinder(2,3.37,3.72,9.18,0,.04,trim,8);
  cylinder(2,2.6,2.95,6.01,0,.035,black,8);
  cone(6.01,2.75,3.06,.155,.061,brass);

  // Number, route badge, year and lamp are separate fittings.
  box(3.70,3.96,-.235,.235,2.22,2.592,ivory);
  box(3.683,3.70,-.212,.212,2.24,2.572,body);
  label('BURLINGTON',3.683,0,2.436,.04);
  label('ROUTE',3.683,0,2.321,.052);
  box(3.76,4.49,-.27,.27,2.592,2.708,black);
  label('1882',3.76,0,2.604,.092);
  cylinder(0,3.823,4.46,0,2.958,.3,black,steps);
  cylinder(0,3.785,3.825,0,2.958,.282,iron,steps);
  cylinder(0,3.756,3.785,0,2.958,.247,steel,steps,'#9ba696');

  // A slatted V pilot, four leading wheels, two coupled axles and
  // a short tender on two trucks.
  box(1.57,1.94,-1.12,1.12,.827,1.08,black);
  box(12.26,12.72,-.25,.25,.89,1.31,iron);
  box(12.54,length,-1.235,1.235,1.05,2.365,body,black,black);
  box(12.43,length,-1.265,1.265,2.363,2.46,iron);
  box(12.8,length-.64,-1,1,2.46,2.675,black);
  box(9.62,12.28,-1.265,1.265,1.31,3.37,body);
  box(9.49,12.44,-1.343,1.343,3.37,3.47,roof);
  box(9.48,12.45,-.98,.98,3.47,3.55,roof);
  for (const s of [-1,1]) {
    const u=s*1.076;
    for (let j=0;j<6;j++) {
      const y=.292+j*.099,x=.026+j*.257;
      quad([x,0,y],[1.71,u,y],[1.71,u,y+.052],[x+.115,0,y+.052],j?iron:steel,s>0);
    }
    quad([.03,0,.293],[1.486,0,.872],[1.486,s*.061,.872],[.03,s*.061,.293],iron,s<0);
    box(1.59,1.77,u-.04,u+.04,.31,.846,iron);
    box(3.08,9.76,u-.196,u+.196,1.37,1.48,black,steel);
    cylinder(0,2.84,3.88,u,1.085,.259,iron,steps,body);
    box(2.89,3.79,u-.193,u+.193,1.22,1.52,body);
    cylinder(0,4.22,9.68,s*.67,2.158,.029,trim,6);
    const d=s*1.27;
    for (const t of [9.93,10.657,11.384]) box(t,t+.577,d-.018,d+.018,2.17,3.206,iron,trim);
    box(9.544,9.62,s*.973-.124,s*.973+.124,2.458,3.217,iron);
    box(9.526,9.544,s*.973-.106,s*.973+.106,2.484,3.19,glass);
    for (const y of [1.206,2.231]) box(12.575,length-.033,s*1.235-.009,s*1.235+.009,y,y+.027,trim);
    label('35',14.67,s*1.235,1.49,.467,ivory,s);
    if (!light) {
      for (const t of [9.93,10.657,11.384]) box(t+.05,t+.527,d-.032,d+.032,2.207,3.16,glass);
      label('35',10.93,d,1.66,.269,ivory,s);
      for (const t of [5.05,6.51,7.98,9.34]) box(t,t+.035,s*.627-.056,s*.627+.056,2.13,2.18,iron);
    }
    function wheel(t,radius,drive=false) {
      const y=railTop+radius,u=.75*s;
      cylinder(1,u-.093,u+.093,y,t,radius,iron,drive?steps:8,black);
      if (!light && drive) {
        for (let i=0;i<9;i++) {
          const a=tau*i/18;
          const at=(p,q)=>[t+p*Math.cos(a)-q*Math.sin(a),s*.853,y+p*Math.sin(a)+q*Math.cos(a)];
          quad(at(-radius,.028),at(radius,.028),at(radius,-.028),at(-radius,-.028),steel,s<0);
        }
        cylinder(1,u-.154,u+.154,y,t,.126,iron,10);
      }
    }
    for (const t of [3.46,5.67]) wheel(t,.406);
    for (const t of [8.52,10.946]) wheel(t,.8128,true);
    for (const t of [13.02,13.95,15.36,16.29]) wheel(t,.414);
    for (const t of [13,15.34]) box(t,t+.98,s*.912-.07,s*.912+.07,.65,1.06,black);
    box(3.67,8.6,s*.954-.039,s*.954+.039,1.019,1.104,steel);
    box(8.52,10.946,s*.987-.048,s*.987+.048,.969,1.053,iron,steel);
  }
  burlingtonSteps(axis,datum,part,api,label);
}

// NBY 2837. Ascend on the right, cross on the level gallery and
// descend on the left. The rear rail closes our inferred return end.
function burlingtonSteps(axis,datum,part,{decks,walkEdges,light},label) {
  const {xy,box,quad,length}=axis;
  const {out,inside,start}=burlingtonGallery,mid=(inside+out)/2;
  const run=.305,n=8,landing=start+n*run,high=1.136;
  const step=(t,r,z,i)=>{
    const pts=[xy(t,out),xy(r,out),xy(r,inside),xy(t,inside)];
    decks.push({id:'travel_rail_exhibit_1933:burlington:'+i,kind:'step',pts,y:datum+z});
    box(t,r,out,inside,-.01,z,'#8b8375','#c2baa9');
  };
  step(landing,length,high,'landing');
  for (let j=0;j<n;j++) {
    const t=start+j*run,z=high*(j+1)/n;
    step(t,t+run,z,j);
    if (light || j%2) continue;
    label('EXIT',t,mid+.55,z-.111,.075,black);
    label('ENTRANCE',t,mid-.55,z-.111,.075,black);
  }
  walkEdges(part,[...part.pts,part.pts[0]],
    [xy(start,out),xy(length,out),xy(length,inside),xy(start,inside)],
    [xy(start,mid),xy(landing,mid)]);
  for (const u of [out,mid,inside]) {
    for (const t of [start,landing]) {
      const h=t===start?0:high;
      box(t-.026,t+.026,u-.023,u+.023,h,h+1,iron);
    }
    const p=(t,d,z)=>[t,u+d,z];
    for (const s of [-1,1]) {
      const d=s*.023;
      quad(p(start,d,.95),p(landing,d,high+.95),p(landing,d,high+1),p(start,d,1),iron,s>0);
    }
    quad(p(start,-.023,1),p(landing,-.023,high+1),p(landing,.023,high+1),p(start,.023,1),steel);
    if (u===mid) continue;
    for (let i=1;i<=8;i++) {
      const t=landing+i*(length-landing)/8;
      box(t-.022,t+.022,u-.022,u+.022,high,high+.991,iron);
    }
    for (const h of [.49,.96]) box(landing,length,u-.023,u+.023,high+h,high+h+.044,iron,steel);
  }
  for (const h of [.49,.96]) box(length-.023,length+.023,out,inside,high+h,high+h+.044,iron,steel);
  const t=start+.066;
  box(t,t+.056,mid-.027,mid+.027,.117,2.937,iron);
  box(t-.053,t+.023,mid-.298,mid+.298,2.681,2.95,ivory);
  label('NO ENTRANCE',t-.053,mid,2.863,.051,black);
  label('AT REAR',t-.053,mid,2.781,.053,black);
  label('OF TRAIN',t-.053,mid,2.708,.05,black);
  for (const [h,w] of [[1.428,1.04],[2.246,.68]]) {
    box(t-.048,t+.005,mid-w,mid,h,h+.225,ivory);
    label('ENTRANCE',t-.048,mid-w/2,h+.071,w*.105,black);
  }
}

export function drawRailDisplay(record,datum,_bottom,api) {
  const [west,east,american,british,capitol,mexican,freight,historic]=record.parts;
  const basis=shelter(west,datum,api,true,american);
  shelter(east,datum,api,false,capitol);
  displayTracks(basis,api.light);
  boarding(basis,datum,api,false);
  boarding(basis,datum,api,true);
  const word=signWriter(datum,api);
  if (historic) burlingtonDisplay(historic,datum,api,word,basis);
  for (const [part,kind,count] of [[american,'burlington',6],[british,'scot',8],
    [capitol,null,6],[mexican,null,5],[freight,'freight',0]]) {
    const axis=local(part,datum,api,kind==='freight');
    const t=kind ? engine(axis,kind,word,api.light) : 0;
    if (count) coaches(axis,t,part,count,api,kind??(part===mexican?'mexican':'capitol'),word,datum);
  }
}
