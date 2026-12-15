import { lettering } from './fair-signs-1893.js';
import { flagPanels } from './roof-cloth-1893.js';
import { exteriorStairs } from './fair-stairs-1893.js';

const verandaDepth=3.68, nosing=3.70;
const treads=Array.from({length:5},(_,i)=>[i*.286,.18*(i+1)]);

// Two flights under the veranda roof. The central post divides the
// entrance, so keep a separate approach to each pair of closed doors.
export function hotelStairs(decks,footprint,datum,front) {
  const base=front.n-front.d/2+verandaDepth-nosing;
  const xy=(x,z)=>[front.e+x,base+z];
  const outer=front.w/20-.26;
  for(const [left,right] of [[-outer,-.24],[.24,outer]]) {
    exteriorStairs(decks,footprint,datum,xy,{left,right,end:nosing-.15,treads});
  }
}

// 59th Street facing the Midway. The first part includes the full veranda.
// Remaining parts in order: two short wings, dining wing, service block,
// east wing, laundry and the low engine room inside the service court.
export function drawHotel(g, light, parts) {
  const [front, west, inner, hall, service, east, laundry, engine] = parts;
  const left = p => p.e-p.w/2, right = p => p.e+p.w/2;
  const south = p => -p.n+p.d/2, north = p => -p.n-p.d/2;
  const x0=left(front), x1=right(front), z0=south(front)-verandaDepth;
  const buff='#cda978', trim='#efdab1', stone='#dac49d', base='#91816d';
  const felt='#5b5855', lead='#666b67', dark='#704c32', shadow='#795d44';
  const box=(x,y,z,w,h,d,color)=>g.box([x,y,z],[w,h,d],color);

  // A run follows a wall from left to right as seen from outside.
  function wall(x,z,X,Z) {
    const len=Math.hypot(X-x,Z-z), u=(X-x)/len, v=(Z-z)/len;
    const at=(t,y,d=0)=>[x+t*u-d*v,y,z+t*v+d*u];
    function panel(t,y,w,h,d,color) {
      g.quad(at(t-w/2,y-h/2,d),at(t+w/2,y-h/2,d),
        at(t+w/2,y+h/2,d),at(t-w/2,y+h/2,d),color);
    }
    const block=(t,y,w,h,d,depth,color)=>
      g.box(at(t,y,d),[w,h,depth],color,Math.atan2(-v,u));
    return {at,panel,block,len};
  }

  function glazing(face,t,floor,w,seed,show) {
    const h=floor===0?2.85:floor===3?1.68:2.19;
    const y=[2.82,7.06,10.57,13.72][floor];
    const {panel,block}=face;
    const panes=['#54707a','#354655','#746b5b','#425561','#455868','#2f4654'];
    panel(t,y,w+.23,h+.28,.04,dark);
    panel(t,y,w,h,.064,panes[seed%panes.length]);
    if (!light || show) {
      const drop=.14+(seed*37%7)*.087;
      if(seed%3) panel(t,y+(h-drop)/2,w,drop,.078,seed%2?stone:'#b59978');
      panel(t,y+.04,w,.088,.09,trim);
    }
    if (!light && show) {
      panel(t,y,.076,h,.098,trim);
      block(t,y-h/2-.135,w+.52,.15,.14,.32,trim);
      panel(t,y+h/2+.21,w+.36,.19,.08,stone);
    }
  }

  // The plan alternates walls and courts. Keep all fenestration outside
  // the joined volumes and retain the low roof below the service windows.
  function run(x,z,X,Z,show=false) {
    const face=wall(x,z,X,Z), {len,panel,block}=face;
    panel(len/2,7.65,len,15.9,0,buff);
    panel(len/2,.27,len,1.12,.024,base);
    panel(len/2,2.77,len,3.93,.018,show?shadow:stone);
    block(len/2,5.04,len,.39,.08,.4,stone);
    block(len/2,15.24,len,.46,.11,.46,stone);
    block(len/2,15.63,len,.14,.15,.65,trim);
    if(!light) {
      block(len/2,14.97,len,.13,.06,.24,shadow);
      panel(len/2,11.99,len,.17,.019,trim);
    }
    if(z===z0 && Z===z0) return face;
    const count=Math.floor(len/(show?2.96:3.23));
    for(let j=0;j<count;j++) {
      const t=len*(j+.5)/count;
      for(let k=0;k<4;k++) glazing(face,t,k,show?1.46:1.29,17*j+7*k,show);
    }
    return face;
  }
  for (const p of parts) {
    const a=left(p), b=right(p), r=north(p), s=p===front?z0:south(p);
    const h=p===engine?4.45:15.59;
    g.quad([a,h,s],[b,h,s],[b,h,r],[a,h,r],felt);
    if (p===engine) box(p.e,2.04,-p.n,p.w-.12,4.68,p.d-.1,'#987461');
  }
  const facade=run(x0,z0,x1,z0);
  run(x1,z0,x1,north(east),true);
  run(x1,north(east),left(east),north(east));
  run(left(east),north(east),left(east),north(laundry));
  run(right(laundry),north(laundry),left(laundry),north(laundry));
  run(left(laundry),north(laundry),left(laundry),north(hall));
  run(left(laundry),south(laundry),right(laundry),south(laundry));
  run(left(east),south(laundry),left(east),north(service));
  run(left(east),north(service),left(service),north(service));
  run(left(service),north(hall),left(hall),north(hall));
  let end=left(hall);
  for(const p of [hall,inner,west]) {
    if(p!==hall) {
      run(end,north(front),right(p),north(front));
      run(right(p),north(front),right(p),north(p));
      run(right(p),north(p),left(p),north(p));
    }
    run(left(p),north(p),left(p),p===west?z0:north(front));
    end=left(p);
  }

  // Six canted oriels along the south elevation, paired around a
  // central entrance. The setbacks between them carry flat windows.
  const oriels=[164,230,296,459,524,588].map(t=>x0+front.w*t/732);
  for(const x of oriels) {
    const outline=[[-2.45,0],[-1.39,1.28],[1.39,1.28],[2.45,0]];
    for(let j=0;j<3;j++) {
      const [a,b]=outline[j], [c,d]=outline[j+1];
      const f=wall(x+a,z0+b,x+c,z0+d);
      f.panel(f.len/2,9.93,f.len,9.88,0,stone);
      for(let k=1;k<4;k++)glazing(f,f.len/2,k,j===1?1.48:.84,k+j,true);
      f.block(f.len/2,14.8,f.len,.22,.06,.29,trim);
      g.quad(f.at(0,14.88),f.at(f.len,14.88),[x+c*.85,15.28,z0],[x+a*.85,15.28,z0],lead);
    }
  }
  for(const x of [x0+4.1,front.e,x1-4.1]) {
    for(const offset of [-1.72,1.72]) {
      const t=x-x0+offset;
      for(let k=1;k<4;k++)glazing(facade,t,k,1.68,9*k+Math.round(t),true);
    }
    for(const offset of [-3.95,0,3.95]) {
      facade.block(x-x0+offset,10.09,.46,9.95,.085,.32,stone);
    }
  }
  for(const [a,b] of [[x0+8,oriels[0]-2.5],[oriels[0]+2.5,oriels[1]-2.5],
    [oriels[1]+2.5,oriels[2]-2.5],[oriels[2]+2.5,front.e-4],
    [front.e+4,oriels[3]-2.5],[oriels[3]+2.5,oriels[4]-2.5],
    [oriels[4]+2.5,oriels[5]-2.5],[oriels[5]+2.5,x1-8]]) {
    const n=Math.round((b-a)/3);
    for(let j=0;j<n;j++) for(let k=1;k<4;k++)
      glazing(facade,a-x0+(b-a)*(j+.5)/n,k,1.29,j+k+Math.round(a),true);
  }

  // Open south veranda, narrow balusters and the main door under cover.
  for (const x of [x0+.15,x1-.15]) {
    box(x,1.95,z0+1.65,.18,.16,3.3,trim);
    for(let k=1;k<9;k++) box(x,1.37,z0+k*.36,.105,.97,.1,stone);
  }
  const veranda=wall(x0,z0+3.34,x1,z0+3.34);
  const span=front.w/20;
  for(const s of [-1,1]) {
    const w=front.w/2-span;
    const x=front.e+s*(span+w/2);
    box(x,.26,z0+1.84,w,1.1,3.68,base);
    box(x,.83,z0+1.84,w,.14,3.68,stone);
  }
  box(front.e,.26,z0+1.11,2*span,1.1,2.22,base);
  box(front.e,.83,z0+1.11,2*span,.14,2.22,stone);
  box(front.e,4.86,z0+1.86,front.w,.31,3.72,lead);
  veranda.block(front.w/2,4.68,front.w,.29,.21,.41,trim);
  for(let j=0;j<=20;j++) {
    const t=.17+j*(front.w-.34)/20;
    veranda.block(t,2.73,.23,3.92,0,.24,trim);
    if(j===10)veranda.block(t,.55,.39,.88,0,.4,stone);
    if(!light) {
      veranda.block(t,1.38,.37,.96,0,.37,stone);
      veranda.block(t,4.37,.56,.31,0,.45,stone);
      veranda.block(t,4.48,.77,.13,0,.5,trim);
      veranda.block(t,1.87,.45,.16,0,.45,trim);
      for(const s of [-1,1]) {
        if((j===0&&s===-1)||(j===20&&s===1))continue;
        g.tri(veranda.at(t,4.48,.05),veranda.at(t,3.66,.05),veranda.at(t+.83*s,4.48,.05),stone);
      }
    }
    if(j===20)break;
    const c=(j+.5)*span;
    if(j===9 || j===10) {
      facade.panel(c,2.56,3.99,3.52,.08,trim);
      facade.panel(c,2.54,3.66,3.19,.1,dark);
      for(const dt of [-.9,.9]) {
        facade.panel(c+dt,2.77,1.47,1.85,.134,'#283b41');
        facade.panel(c+dt,1.42,1.52,.59,.15,'#966243');
        if(!light) {
          facade.block(c+dt,2.78,.055,1.85,.17,.062,trim);
          facade.block(c+dt,3.34,1.48,.064,.17,.062,trim);
          facade.block(c+dt-Math.sign(dt)*.68,1.94,.071,.39,.21,.11,'#cba359');
        }
      }
    } else {
      glazing(facade,c,0,2.67,j+1,true);
      veranda.block(c,1.94,span,.14,0,.18,trim);
      if(!light) {
        veranda.block(c,1.02,span,.12,0,.19,trim);
        veranda.panel(c,.43,3.3,.47,.35,shadow);
        for(let k=1;k<13;k++)veranda.panel(c+span*(k/13-.5),1.4,.104,1,.013,stone);
      } else veranda.panel(c,1.35,span,.88,0,'#af936a');
    }
  }
  for(const [z,h] of treads) {
    box(front.e,h/2-.065,z0+nosing-.20-z,2*span,h+.13,.29,base);
    box(front.e,h-.038,z0+nosing-.17-z,2*span,.076,.34,stone);
  }

  // The April tour plan and later Sanborn survey disagree on the name.
  // The entrance carries only a reconstructed building-use sign.
  veranda.block(front.w/2,4.82,6.5,.67,.49,.17,dark);
  lettering((tint,...points)=>g.quad(...points.map(p=>veranda.at(...p)),tint),
    'HOTEL',front.w/2,4.595,.58,3.71,.46,trim,'roman');
  if(!light) for(const u of [-1,1]) {
    const x=front.e+u*span/2;
    box(x,4.44,z0+1.51,.065,.62,.065,dark);
    g.oval([x,4.07,z0+1.51],[.23,.275,.23],'#ebdab6',8,5);
    box(x,4.32,z0+1.51,.29,.085,.29,dark);
  }

  // Raised roof panels, central and corner crowns from the engraved view.
  const cloth=[];
  function flag(x,z,h) {
    g.rod([x,15.6,z],[x,h,z],.085,.055,stone,5,false);
    flagPanels((tint,...points)=>{
      const start=g.quad(...points.map(p=>p.xyz),tint);
      points.forEach(({wind},i)=>{cloth[start+i]=wind;});
    },[x,z],[x+3.45,z],h-.18,1.72,light,
      {colors:['#ad503e','#efe5cb'],bands:13,canton:'#3e5264',split:.5,reverse:false});
  }
  for(const x of [x0+4.16,front.e,x1-4.16]) {
    const t=x-x0, h=x===front.e?18.4:17.68;
    facade.block(t,(15.62+h)/2,8.32,h-15.62,-.25,.81,buff);
    facade.block(t,h,8.64,.25,-.28,1.05,trim);
    for(let j=-2;j<=2;j++) {
      facade.panel(t+j*1.48,16.48,1.18,.96,.17,shadow);
      facade.panel(t+j*1.48,16.48,.87,.67,.19,trim);
    }
    for(const dx of [-3.87,3.87]) {
      facade.block(t+dx,(15.5+h)/2,.56,h-14.75,-.19,.91,stone);
      facade.block(t+dx,h+.4,.82,.18,-.17,1.08,trim);
      flag(x+dx,z0-.15,h+5.3);
    }
    if(!light)flag(x,z0-.15,h+5.6);
  }
  for(const x of [x0+front.w/4,x1-front.w/4]) {
    facade.block(x-x0,16.26,front.w/2-8.32,1.41,-.24,.47,stone);
    facade.block(x-x0,16.95,front.w/2-8.32,.17,-.21,.65,trim);
  }

  // The east return terminates in a flag cluster. The repeated cornice
  // brackets and articulated parapets break up the long street elevations.
  const side=wall(x1,z0,x1,north(east));
  const t=side.len-4.16;
  side.block(t,16.59,8.32,2.04,-.25,.8,buff);
  side.block(t,17.68,8.6,.25,-.28,1.03,trim);
  for(const dx of [-3.87,0,3.87]) {
    if(light && dx===0)continue;
    side.block(t+dx,16.74,.56,2.45,-.19,.91,stone);
    flag(x1-.22,north(east)+4.16-dx,22.98);
  }
  if(!light) {
    for(const face of [facade,side]) {
      const n=Math.floor(face.len/1.36);
      for(let j=0;j<n;j++)face.block(face.len*(j+.5)/n,14.84,.31,.49,.16,.43,stone);
      for(let j=0;j<n;j++)face.block(face.len*(j+.5)/n,15.06,.43,.16,.17,.46,trim);
      face.panel(face.len/2,5.58,face.len,.15,.041,trim);
    }
    for(const x of [x0+4.16,front.e,x1-4.16]) {
      const h=x===front.e?18.4:17.68;
      for(let j=-8;j<=8;j++)facade.block(x-x0+j*.418,h-.34,.18,.44,.22,.29,stone);
      facade.block(x-x0,17.14,7.36,.12,.14,.25,trim);
    }
  }

  // The Sanborn dining-room lights and the engine house in the court.
  for(let i=0;i<3;i++) {
    const x=x1-20.3,z=z0-18.9-i*6.45;
    const a=[x-4.5,15.6,z+1.5], b=[x+4.5,15.6,z+1.5];
    const c=[x+4.5,15.6,z-1.5], d=[x-4.5,15.6,z-1.5];
    const p=[x-3.2,16.76,z], q=[x+3.2,16.76,z];
    g.quad(a,b,q,p,'#9aacac');g.quad(c,d,p,q,'#697e81');
    g.tri(a,p,d,lead);g.tri(b,c,q,lead);
    box(x,16.76,z,6.46,.12,.13,lead);
    if(!light)for(let k=-3;k<=3;k++)for(const s of [-1,1])
      g.rod([x+k,15.6,z+s*1.5],[x+k,16.76,z],.052,.052,lead,4,false);
  }
  box(engine.e,10.21,-engine.n,1.58,12.2,1.58,'#935d41');
  box(engine.e,16.25,-engine.n,1.84,.33,1.84,dark);
  // The one-storey plant marked “2 dynamos” and its brick stack.
  // Steam vents and double service doors face the interior court.
  const plant=wall(right(engine),south(engine),right(engine),north(engine));
  plant.block(plant.len/2,4.25,plant.len,.2,0,.37,lead);
  for(const t of [plant.len*.26,plant.len*.74]) {
    plant.block(t,1.43,2.43,2.97,0,.15,dark);
    for(const u of [-1,1]) {
      plant.block(t+u*.55,1.36,1.05,2.72,.083,.056,'#695647');
      plant.panel(t+u*.55,2.09,.84,1.02,.114,'#35424a');
    }
    plant.panel(t,3.52,2.45,.68,.013,'#473d37');
    if(!light) for(let j=0;j<5;j++)plant.block(t,3.25+j*.13,2.45,.045,.05,.11,lead);
  }
  for(const y of [5.31,14.94,15.92]) box(engine.e,y,-engine.n,1.75,.19,1.75,'#ad7553');
  box(engine.e,16.427,-engine.n,1.23,.036,1.23,'#322b27');
  return cloth;
}
