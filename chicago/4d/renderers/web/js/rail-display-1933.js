/** Railroad Exhibition. Sanborn image 5, Official Guide pp. 49–50,
 * 220–221 and Newberry 2768, 2791. See RAIL-DISPLAY.md. */
import { signWriter } from './exhibition-signs-1933.js';

const black='#1f2526', iron='#373e40', steel='#81969e', nickel='#d4d6d2';
const glass='#315264', timber='#655442', ivory='#f6e7c7', brass='#d2a65a';
const railTop=.245, deck=.135;
const tau=Math.PI*2;

// Each registered rectangle starts at its north-west corner. t runs along
// the track, u across it to the left. Reverse both axes for the south engine.
function local(part,datum,{vertex,strip},reverse=false) {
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
  return {xy,quad,box,lid,cylinder,width,length};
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
  for (const [index,route] of routes.entries()) {
    for (let i=1;i<route.length;i++) {
      const [a,u]=route[i-1],[b,v]=route[i];
      const low=.093+.0008*index, z=railTop+.0008*index;
      const lane=(l,r,h,c)=>quad([a,u+l,h],[b,v+l,h],[b,v+r,h],[a,u+r,h],c);
      lane(-1.62,1.62,low,'#746f62');
      if (!light) {
        for (let t=a+.28;t<b-.12;t+=.53) {
          const y=u+(v-u)*(t-a)/(b-a);
          axis.lid(t-.1145,t+.1145,y-1.22,y+1.22,low+.02,timber);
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
  label('THE',-3.64,6.19,.24);
  label('ROYAL SCOT',-3.67,5.46,.423);
  label('THE',.18,6.19,.24);
  label('BURLINGTON',.17,5.46,.419);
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
function engine(axis,type,word,light) {
  const {xy,box,cylinder,quad}=axis;
  const british=type==='scot', freight=type==='freight';
  const body=british?'#652329':black, r=british ? .93 : 1.17;
  const center=british?2.57:2.82, nose=british ? .81 : 1.29;
  const cab=british?10.6:13.34, tail=cab+(british?2.72:3.29);
  const tender=british?20.37:freight?30.81:29.6;
  const hw=axis.width*.49, steps=light?10:22;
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
  box(cab,tail,-hw,hw,1.33,top+.22,body);
  box(cab-.14,tail+.14,-hw-.06,hw+.06,top+.22,top+.36,iron);
  for (const s of [-1,1]) {
    const u=s*hw;
    box(.7,cab,u-.12,u+.12,1.57,1.69,iron,steel);
    box(cab+.38,tail-.37,u-.022,u+.022,2.31,top-.06,glass);
    box(cab+1.1,cab+1.18,u-.037,u+.037,2.31,top-.06,iron);
    if (!light) {
      cylinder(0,nose+.33,cab+.3,s*r,center+.37,.036,steel,6);
      cylinder(0,nose+.5,cab,s*(r+.08),center-.15,.065,iron,6);
      box(2.15,3.68,u-.13,u+.13,.73,1.49,iron);
      cylinder(0,1.88,2.55,s*(hw-.24),1.04,.35,iron,14,steel);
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
      // Stanchions running down to the wide slatted pilot.
      const a=s*1.19,b=s*1.32;
      quad([.34,a,.86],[.34,b,.86],[1.9,b,3.59],[1.9,a,3.59],steel,s>0);
      if (!light) {
        for (let i=0;i<7;i++) {
          const t=.41+i*.128,z=.89+i*.225;
          box(t,t+.085,s*1.16-.16,s*1.16+.16,z,z+.041,steel);
        }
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
    if (!light) {
      cylinder(0,.38,.74,0,1.4,.16,steel,12);
      cylinder(2,1.36,1.77,.47,0,.095,iron,10);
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
      for (const [u,z] of [[-.08,2.98],[.25,2.61]]) {
        box(nose-.21,nose-.12,u-.24,u+.24,z-.093,z+.093,iron);
        letter('3000',-u-.216,z-.06,.122,.226);
      }
      box(nose-.23,nose-.11,-.34,.34,1.9,2.43,ivory);
      box(nose-.24,nose-.23,-.31,.31,1.94,2.39,'#343b3a');
      letter('BURLINGTON',-.28,2.2,.063,.245);
      letter('ROUTE',-.184,2.058,.08,.245);
      cylinder(2,4.08,4.35,nose+.11,0,.134,brass,10);
      cylinder(2,4.04,4.12,nose+.11,0,.184,brass,10);
    }
  }
  const lamp=british?3.61:3.01;
  cylinder(0,nose-.34,nose+.07,british?0:-.46,lamp,.211,iron,steps);
  cylinder(0,nose-.37,nose-.335,british?0:-.46,lamp,.161,steel,steps,ivory);
  box(.12,.58,-.12,.12,.65,1.11,iron);

  // Separate driving wheels, coupling rod, leading bogie and coal tender.
  const drivers=freight?[5.8,7.68,9.56,11.44]:british?[5.24,7.36,9.48]:[6.44,8.56,10.68];
  const radius=freight ? .89 : .99;
  const wheels=(t,r,drive=false)=>{
    for (const s of [-1,1]) {
      const u=.75*s,z=railTop+r;
      cylinder(1,u-.092,u+.092,z,t,r,iron,drive?steps:8,black);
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
    for (const t of drivers) cylinder(1,s*.84-.24,s*.84+.24,.95,t,.099,steel,8);
    box(drivers[0],drivers.at(-1),s*1.03-.055,s*1.03+.055,.89,1.01,steel);
    box(2.21,drivers[1],s*1.17-.05,s*1.17+.05,1.02,1.125,nickel);
  }
  box(tail+.08,tender,-hw,hw,1.08,3.16,body,black);
  box(tail+.37,tender-.56,-hw+.24,hw-.24,3.16,3.47,iron,black);
  for (const t of [tail+.8,tail+2.15,tender-2.15,tender-.8]) wheels(t,.48);
  return tender+.15;
}

function coaches(axis,start,part,count,light) {
  const {box,quad,width,length}=axis;
  const pitch=(length-start)/count;
  const w=width*.48, h=part.height_m;
  const top=Math.min(4.2,h), body=part.wall;
  for (let i=0;i<count;i++) {
    const a=start+pitch*i,b=a+pitch-.28;
    box(a,b,-w,w,1.06,top-.41,body);
    box(a+.08,b-.08,-w+.16,w-.16,top-.41,top-.21,part.roof);
    box(a+.15,b-.15,-w+.48,w-.48,top-.21,top,part.roof);
    for (const t of [a+1,b-3.8]) {
      box(t,t+2.8,-w+.33,w-.33,.53,1.08,iron);
      for (const u of [-.75,.75]) {
        if (light) box(t+.21,t+2.59,u-.091,u+.091,railTop,.6,black);
        else for (const x of [t+.5,t+2.3]) axis.cylinder(1,u-.083,u+.083,.664,x,.42,iron,7,black);
      }
    }
    for (const s of [-1,1]) {
      const side=(t,r,z,y,tint,depth=.018)=>quad([t,s*(w+depth),z],[r,s*(w+depth),z],
        [r,s*(w+depth),y],[t,s*(w+depth),y],tint,s>0);
      side(a+.16,b-.16,2.01,3.08,glass);
      side(a+.08,b-.08,1.91,1.944,brass);
      const bays=light?6:12;
      for (let j=1;j<bays;j++) {
        const x=a+(b-a)*j/bays;
        side(x-.094,x+.094,1.99,3.11,body,.03);
      }
      if (light) continue;
      side(a+.18,a+1.31,1.1,top-.48,iron,.036);
      side(a+.37,a+1.12,1.89,2.98,glass,.047);
      side(a+.25,a+1.26,1.33,1.37,brass,.05);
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

export function drawRailDisplay(record,datum,_bottom,api) {
  const [west,east,american,british,capitol,mexican,freight]=record.parts;
  const basis=shelter(west,datum,api,true,american);
  shelter(east,datum,api,false,capitol);
  displayTracks(basis,api.light);
  boarding(basis,datum,api,false);
  boarding(basis,datum,api,true);
  const word=signWriter(datum,api);
  for (const [part,kind,count] of [[american,'burlington',6],[british,'scot',8],
    [capitol,null,6],[mexican,null,5],[freight,'freight',0]]) {
    const axis=local(part,datum,api,kind==='freight');
    const t=kind ? engine(axis,kind,word,api.light) : 0;
    if (count) coaches(axis,t,part,count,api.light);
  }
}
