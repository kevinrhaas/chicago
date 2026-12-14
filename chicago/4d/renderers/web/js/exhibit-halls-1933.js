/** T-4199. See EXHIBIT-HALLS.md for the April plans, photographs, colour
 * plates and limits. These surfaces belong to the original district batch. */
import { facadeFrame } from './exhibition-facades-1933.js';

const ivory='#fff4d8', gold='#edaf3d', silver='#d4d6d2', ash='#a59f92';
const marine='#204477', dark='#212b40', wine='#bd3430', teal='#3a8576';

// Edge numbers always refer to the registered rings. Give the drawing
// functions a frame in which positive depth faces the street or court.
function faces(pts, frame, visit) {
  const next=i=>pts[(i+1)%pts.length];
  const area=pts.reduce((s,[x,y],i)=>s+x*next(i)[1]-y*next(i)[0],0);
  pts.forEach((a,i)=>{
    const b=next(i);
    visit(area>0 ? frame(a,b) : frame(b,a),i);
  });
}

function shell(api,pts,bottom,top,wall,roof) {
  pts.forEach((p,i)=>api.strip(p,pts[(i+1)%pts.length],bottom,top,wall));
  api.slab(pts,top,roof);
}

function doors({panel},x,w,low,high,light) {
  panel(x-w/2,x+w/2,low,high,dark,.045);
  panel(x-.05,x+.05,low,high,silver,.08);
  if (light) return;
  for (const side of [-1,1]) {
    const c=x+side*w*.25;
    panel(c-w*.19,c+w*.19,low+.31,high-.24,'#486276',.069);
    panel(x+side*.17-.035,x+side*.17+.035,low+.73,low+1.17,gold,.087);
  }
}

// General Exhibits. The 45-foot end of each transept has a low public
// entrance, a rounded return, a stepped shoulder and a thin upright blade.
// Build the upper stages *within* the outline of the mapped base.
function tower(part,datum,bottom,api,frame) {
  const {pts,height_m:h}=part;
  const {light}=api;
  const front=frame(pts[2],pts[1]);
  const {xy,w,panel,ledge}=front;
  const canopy=4.2;
  shell(api,pts,bottom,datum+canopy,dark,part.roof);
  for (let i=0;i<5;i++) {
    const x=(i+.5)*w/5;
    doors(front,x,w/5-.2,.08,3.46,light);
    panel(x-w/10,x-w/10+.14,0,canopy,silver,.12);
  }
  ledge(-.1,w+.1,canopy-.24,canopy,ivory,2.25,marine);
  if (!light) ledge(0,w,canopy-.19,canopy-.11,gold,2.27);

  // The quarter round is segmented at close range. It meets the long,
  // north-facing wall, behind the low roof of the entrance terrace.
  const radius=4, segments=light ? 5 : 12;
  const curve=[];
  for (let i=0;i<=segments;i++) {
    const t=Math.PI*.5*i/segments;
    curve.push(xy(w-radius+radius*Math.sin(t),-.5-radius*(1-Math.cos(t))));
  }
  const drum=[...curve,xy(w,-9.1),xy(w-radius,-9.1)];
  const top=datum+h-3.45;
  shell(api,drum,datum+canopy,top,'#77acae',part.roof);
  for (let i=0;i<segments;i++) {
    const a=curve[i], b=curve[i+1];
    const edge=frame(a,b);
    if (light || i%2===0) edge.panel(0,.05,canopy,h-3.45,'#376376',.035);
    edge.panel(0,edge.w,top-datum-.13,top-datum,marine,.024);
  }
  function stage(left,right,setback,rise,tint) {
    const plan=[xy(left,-setback),xy(right,-setback),xy(right,-9),xy(left,-9)];
    shell(api,plan,datum+canopy,datum+rise,tint,part.roof);
    return frame(plan[0],plan[1]);
  }
  stage(6.6,w-radius,1.45,h-2.18,gold);
  const blade=stage(2.15,7.8,2.35,h,marine);
  blade.panel(.16,.45,canopy,h,'#f4c553',.07);
  blade.panel(.52,.62,canopy,h,silver,.07);

  // Printed p. 97. Fine horizontal fluting on a dark return. Keep the
  // repeated edge even in Light, where each slat is a single flat face.
  const flute=stage(-.64,2.15,2.5,h-.56,'#353d55');
  const pitch=(h-.56-canopy)/23;
  const south=frame(xy(-.64,-9),xy(-.64,-2.5));
  south.panel(0,south.w,canopy,h-.56,marine,.033);
  for (let i=0;i<23;i++) {
    const y=canopy+i*pitch;
    if (light) flute.panel(0,flute.w,y,y+pitch*.55,silver,.08);
    else flute.ledge(0,flute.w,y,y+pitch*.55,silver,.16,'#737e84');
  }
  // Bent brackets under the projecting eave in the guide detail.
  if (!light) {
    for (let i=1;i<5;i++) {
      const x=i*w/5;
      api.strip(xy(x-.055,.18),xy(x+.055,.18),datum+3.49,datum+canopy-.23,
        silver,xy(x+.055,1.98),xy(x-.055,1.98));
      ledge(x-.068,x+.068,3.42,3.61,silver,.23,ash);
      panel(x-.05,x+.05,canopy-.27,canopy,silver,1.99);
    }
  }
}

function general(record,datum,bottom,api,frame) {
  const {light}=api;
  // Two longitudinal galleries, four sets of five surveyed parts, then
  // the oval terminal hall. There is no fifth tower on the April plan.
  const end=record.parts.length-1;
  for (const [i,part] of record.parts.entries()) {
    const {pts,height_m:h}=part;
    const role=i<2 || i===end ? -1 : (i-2)%5;
    if (role===3) {
      tower(part,datum,bottom,api,frame);
      continue;
    }
    const wall=i===end ? ivory : role===0 ? '#eacca3' :
      role===1 ? '#bc4e34' : role===2 ? '#84b5b9' : '#62646a';
    shell(api,pts,bottom,datum+h,wall,part.roof);
    faces(pts,frame,(face,j)=>{
      const {w,panel,ledge}=face;
      if (i===end) {
        panel(0,w,h-1.34,h-.57,marine,.065);
        panel(0,w,h-.55,h,ivory,.085);
        if (w>8 && j===10) doors(face,w/2,4,0,3.32,light);
      } else if (role===2 && w>28) {
        // The southern sides in the Kaufmann & Fabry panorama have
        // regular upright seams, dark bases and unbroken roof lines.
        panel(0,w,0,3.6,dark,.07);
        panel(0,w,h-.33,h,marine,.06);
        for (let k=1;k<7;k++) {
          const x=w*k/7;
          if (light) panel(x-.09,x+.09,3.6,h,marine,.09);
          else ledge(x-.09,x+.09,3.6,h,marine,.17,'#4e7480');
        }
      } else if (role===0 && j<3) {
        // Low sill and terrace rail turn the clipped entrance corner.
        panel(0,w,0,.31,ash,.05);
        ledge(0,w,3.4,3.56,ivory,.84,ash);
        panel(0,w,h-1,h-.27,gold,.09);
        panel(0,w,h-.27,h,marine,.08);
        panel(0,w,h-.08,h,ivory,.13);
        const bays=Math.max(1,Math.round(w/4.9));
        for (let k=0;k<bays;k++) {
          const x=w*(k+.5)/bays;
          if (k===Math.floor(bays/2)) doors(face,x,2.64,0,3.17,light);
          else panel(x-1.78,x+1.78,.48,3.03,'#54646b',.08);
          if (!light) {
            for (const offset of [-.25,.25]) {
              const rail=x+offset*w/bays;
              panel(rail-.038,rail+.038,h-.32,h,ivory,.12);
              panel(rail-.036,rail+.036,.48,3.03,'#9eafa8',.11);
            }
            panel(x-1.78,x+1.78,2.45,2.51,silver,.111);
          }
        }
      } else if (role===1 && w>10) {
        panel(0,w,h-1.8,h-.17,'#342d38',.085);
        panel(0,w,h-.17,h,silver,.12);
      } else if (i===1 && j===1) {
        // The arcade faces the spaces between the four projecting halls.
        const count=Math.round(w/5);
        for (let k=0;k<count;k++) {
          const x=w*k/count;
          panel(x+.21,x+w/count-.21,.15,3.56,dark,.04);
          if (!light) panel(x,x+.17,0,3.67,ivory,.09);
        }
        ledge(0,w,3.57,3.77,ivory,.75,ash);
        panel(0,w,3.8,h,gold,.05);
      } else if (role===4 && j===3) {
        panel(0,w,h-1.45,h-.86,ash,.04);
        doors(face,w/2,2.86,0,3.1,light);
      }
    });
  }
}

// States court. The View Book describes thirty participating states. The
// allocation along the four mapped wings is an estimate. The coloured
// plaques deliberately omit lettering, state seals and individual devices.
const colours=[wine,marine,'#658098',teal,marine,'#93454b','#536b97','#c88f43'];

// A pole slopes into the court. Construct the fabric in short, progressively
// deeper folds from its sloped hoist so that the banners remain legible from
// both the garden path and a view looking down the arcade.
function banner(face,x,h,tint,datum,api) {
  const {xy}=face;
  const {vertex,strip,light}=api;
  const foot=datum+h-3.42;
  const point=(z,d)=>xy(x+d,.22+z*.89);
  face.ledge(x-.11,x+.11,h-3.54,h-3.29,gold,.3,ash);
  strip(point(0,-.043),point(0,.043),foot,foot+3.34,silver,
    point(3.34,.043),point(3.34,-.043));
  // Crossed faces keep the shafts visible looking along a row of flags.
  const pole=z=>[xy(x,.18+z*.89),xy(x,.26+z*.89)];
  strip(...pole(0),foot,foot+3.34,ash,...pole(3.34).reverse());
  const folds=light ? 3 : 6;
  const edge=(u,y)=>{
    const dz=3.24-y*1.04;
    const wave=Math.sin(u*Math.PI*2)*u;
    const loc=xy(x+2.08*u,.22+dz*.89+.56*wave+.21*u);
    return [loc,foot+dz-.34*u*u+.13*wave];
  };
  for (let i=0;i<folds;i++) {
    const a=edge(i/folds,1),b=edge((i+1)/folds,1);
    const c=edge((i+1)/folds,0),d=edge(i/folds,0);
    for (const [p,y] of [a,b,c,a,c,d]) vertex(p,y,i===0 && !api.light ? ivory : tint);
  }
}

function stateBay(face,x,width,h,k,datum,api) {
  const {panel,ledge,xy}=face;
  const tint=colours[k%colours.length];
  const half=Math.min(width*.38,1.81);
  panel(x-half,x+half,4.04,h-.45,tint,.076);
  for (const side of [-1,1]) {
    const axis=x+side*half;
    panel(axis-.065,axis+.065,4,h-.39,gold,.118);
    if (!api.light) {
      const border=x+side*(half+.12);
      ledge(border-.065,border+.065,1.72,h-.31,'#f9d893',.18,'#ac885e');
    }
  }
  if (k%5===3 || k%5===0) {
    for (const side of [-1,1]) {
      const axis=x+side*half*.54;
      panel(axis-.2,axis+.2,4.04,h-.45,ivory,.119);
    }
  }
  // Gold shield outline and a smaller inset in a contrasting metal.
  const shield=(z,w,y,t)=>{
    const shape=[[x-w,y+.54],[x+w,y+.54],[x+w*.84,y-.22],[x,y-.86],[x-w*.84,y-.22]];
    for (let i=1;i<4;i++) {
      for (const j of [0,i,i+1]) api.vertex(xy(shape[j][0],z),datum+shape[j][1],t);
    }
  };
  shield(.15,.76,h-1.77,gold);
  if (!api.light) {
    shield(.17,.57,h-1.71,'#ce7a1e');
    shield(.19,.44,h-1.67,'#f3c657');
  }
  doors(face,x,2.44,1.72,3.97,api.light);
  panel(x-1.85,x+1.85,0,1.21,dark,.05);
  if (!api.light) {
    ledge(x-1.43,x-1.26,1.72,4.02,ivory,.29,ash);
    ledge(x+1.26,x+1.43,1.72,4.02,ivory,.29,ash);
    panel(x-.07,x+.07,0,1.25,ivory,.09);
  }
  banner(face,x,h,tint,datum,api);
}

function triumphalArch(face,x,r,datum,api) {
  const {xy,panel}=face;
  const spring=3.85;
  panel(x-r,x+r,1.72,spring,dark,.093);
  const steps=api.light ? 10 : 22;
  const arc=(i,radius)=>{
    const angle=i*Math.PI/steps;
    return [xy(x+radius*Math.cos(angle),.092),datum+spring+radius*Math.sin(angle)];
  };
  for (let i=0;i<steps;i++) {
    const a=arc(i,r),b=arc(i+1,r),c=arc(i+1,r+.24),d=arc(i,r+.24);
    api.vertex(xy(x,.092),datum+spring,dark);
    api.vertex(...a,dark);
    api.vertex(...b,dark);
    for (const p of [a,b,c,a,c,d]) api.vertex(...p,gold);
  }
  for (const side of [-1,1]) {
    const jamb=x+side*(r+.12);
    panel(jamb-.12,jamb+.12,1.72,spring,gold,.10);
    panel(x+side*1.31-.06,x+side*1.31+.06,1.72,spring,silver,.115);
  }
}

function states(record,datum,bottom,api,frame) {
  // Each pair is the wall number from the April drawing and the number
  // of standard bays. The two long faces also frame a giant arch.
  const walls=[{9:8},{0:2,7:4},{9:7,10:2},{10:7}];
  let k=0;
  for (const [i,part] of record.parts.entries()) {
    const {pts,height_m:h}=part;
    shell(api,pts,bottom,datum+h,ivory,part.roof);
    faces(pts,frame,(face,j)=>{
      const {w,panel,ledge}=face;
      if ((i===0 && j===10) || (i===1 && j===6)) return; // Sanborn seam
      if ((i===0 && j===7) || (i===3 && j===8)) return; // Federal Building joins
      const count=walls[i][j];
      panel(0,w,0,.28,ash,.025);
      if (!count) {
        panel(0,w,h-.26,h,ash,.037);
        if (w>25) {
          doors(face,w/2,3.2,0,3.3,api.light);
          ledge(w/2-2.45,w/2+2.45,3.3,3.53,ivory,1.12,ash);
        }
        return;
      }
      ledge(0,w,h-.29,h,gold,.32,'#b07930');
      ledge(0,w,1.26,1.72,ivory,.7,ash);
      panel(0,w,1.22,1.29,ash,.71);
      const opening=i===0 || i===3;
      const pitch=w/(count+(opening ? 1.45 : 0));
      let start=0;
      for (let n=0;n<count;n++) {
        if (opening && n===Math.floor(count/2)) {
          const span=1.45*pitch;
          triumphalArch(face,start+span/2,3.31,datum,api);
          start+=span;
        }
        stateBay(face,start+pitch/2,pitch,h,k++,datum,api);
        if (!api.light) {
          const p=start+.11;
          ledge(p,p+.2,1.72,h-.28,'#ffe199',.18,ash);
          panel(start,start+pitch,1.71,1.81,'#fff8dd',.705);
        }
        start+=pitch;
      }
    });
  }
}

function garden(record,datum,bottom,api,frame) {
  // A 22-foot hall, its 10-foot service return, a narrow 14-foot building
  // and five detached displays. View Book leaf 22, bottom right.
  const booths=record.id==='radiator_booths';
  for (const [i,part] of record.parts.entries()) {
    const {pts,height_m:h}=part;
    const kiosk=booths && i>0;
    const accent=kiosk ? [null,wine,'#ed9950',marine,teal,'#ba5954'][i] : '#c97456';
    if (booths) {
      shell(api,pts,bottom,datum+h,ivory,part.roof);
    } else {
      // A change of height across the west side is shown on Sanborn 2.
      const split=[pts[0][0]+10.1,pts[0][1]+.234];
      const high=[split,pts[1],pts[2],pts[3]];
      const low=[pts[0],split,pts[3],...pts.slice(4)];
      shell(api,low,bottom,datum+3.048,'#e5ddc8',part.roof);
      shell(api,high,datum+3.048,datum+h,ivory,part.roof);
      api.strip(split,pts[1],bottom,datum+3.048,ivory);
      api.strip(pts[1],pts[2],bottom,datum+3.048,ivory);
      api.strip(pts[2],pts[3],bottom,datum+3.048,ivory);
    }
    faces(pts,frame,(face,j)=>{
      const {panel,ledge,w}=face;
      if (!booths && j>2) return;
      const x0=!booths && j===0 ? w-10.1 : w;
      const front=kiosk || (booths ? j===2 : j===1 || j===2);
      ledge(0,x0,h-.27,h-.12,ivory,kiosk ? .44 : .35,ash);
      panel(0,x0,h-.12,h,accent,.048);
      if (!front) return;
      const count=kiosk ? 1 : Math.max(2,Math.floor(w/5));
      const bay=w/count;
      for (let k=0;k<count;k++) {
        const x=bay*(k+.5);
        if (kiosk) {
          panel(.27,w-.27,.6,h-.5,'#5a7884',.055);
          panel(.27,w-.27,.55,.7,accent,.11);
          panel(w*.5-.045,w*.5+.045,.62,h-.5,silver,.09);
          if (!api.light) ledge(.22,w-.22,h-.58,h-.47,accent,.42);
        } else {
          const entry=k===Math.floor(count/2);
          if (entry) {
            doors(face,x,3.12,.05,3.15,api.light);
            ledge(x-2.1,x+2.1,3.15,3.34,ivory,1.06,ash);
          }
          for (const side of [-1,1]) {
            const a=x+side*bay*.31;
            panel(a-.22,a+.22,entry ? 3.38 : .43,h-.5,'#416277',.046);
            if (!api.light) ledge(a+.22,a+.36,.21,h-.32,ivory,.23,ash);
          }
        }
      }
    });
  }
}

export function drawExhibitHall(record,datum,bottom,api) {
  const frame=facadeFrame(datum,api);
  if (record.id==='general_exhibits') general(record,datum,bottom,api,frame);
  else if (record.id==='states_building') states(record,datum,bottom,api,frame);
  else if (record.id==='american_radiator' || record.id==='radiator_booths') {
    garden(record,datum,bottom,api,frame);
  } else {
    for (const part of record.parts) api.draw(part,datum,bottom);
  }
}
