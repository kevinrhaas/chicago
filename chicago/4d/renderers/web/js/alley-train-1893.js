// SPDX-License-Identifier: GPL-3.0-or-later
// South Side Elevated, pre-electrification. Origin on the rail head at
// Congress. The headlight faces north (-z), into the terminal stub.
import { sculpture } from './basin-mesh.js';

/** T-4414: the running train's wheelsets, in the engine's own frame and a coach's (centre 0). */
export const ENGINE_AXLES=Object.freeze([{z:4.1,r:.55,driver:true},{z:5.65,r:.55,driver:true},{z:8.08,r:.37},{z:9.58,r:.37}]);
export const coachAxles=length=>[-1,1].flatMap(s=>[-.87,.87].map(d=>({z:s*(length/2-2.53)+d,r:.36})));
/** The engine's front (the buffer beam) and where the first coach's centre stands behind it. */
export const ENGINE_FRONT=1.6, coachCentre=(length,j)=>10.86+length/2+j*(length+.44);

/**
 * `opts` (T-4414, the trains that run): `wheels:false` leaves the wheelsets out (they turn,
 * drawn by alleyWheelset); `engine:false` draws no engine; `coaches`: the centres to draw coaches
 * at; `open:true` opens the coach windows (July, the sashes raised) and the cab sides, with the
 * seats inside, so the riders and the crew show.
 */
export function alleyTrain(train,full,opts={}) {
  const {coach_length_m:length,coach_height_m:height,coach_width_m:width}=train;
  const {wheels=true,engine=true,open=false}=opts;
  const coaches=opts.coaches ?? Array.from({length:train.coaches},(_,j)=>coachCentre(length,j));
  const {box,rod,quad,tri,lathe,geometry}=sculpture();
  const iron=0x2c3030, steel=0x85867d, green=0x24433d, brass=0xc09c56;
  const oak=0x73402a, trim=0xd4ac71, glass=0x344954, roof=0x5e5c52;
  const bar=(a,b,r,color=iron)=>rod(a,b,r,r,color,6,false);
  function axle(z,r,driver=false) {
    if(!wheels) return;
    rod([-.81,r,z],[.81,r,z],.1,.1,iron);
    for(const side of [-1,1]) {
      const at=x=>[side*x,r,z];
      rod(at(.66),at(.78),r,r,steel,full?16:8);
      rod(at(.78),at(.8),r*.9,r*.9,iron,full?16:8);
      if(driver&&full) {
        for(let k=0;k<6;k++) {
          const a=Math.PI*k/6,y=.84*r*Math.cos(a),d=.84*r*Math.sin(a);
          bar([side*.8,r-y,z-d],[side*.8,r+y,z+d],.026,steel);
        }
        rod(at(.8),at(.89),.114,.114,brass);
      }
    }
  }

  // Baldwin Forney. Two coupled driver axles under the boiler and a
  // swivelling four-wheel truck beneath the tank behind the cab.
  if(engine) drawEngine();
  function drawEngine() {
  for(const z of [4.1,5.65])axle(z,.55,true);
  for(const z of [8.08,9.58])axle(z,.37);
  box([0,.82,6.35],[1.23,.27,8.18],iron);
  box([0,.76,2.12],[2.46,.39,.26],0x822f24);
  box([0,.74,1.84],[.36,.2,.43],iron);
  box([0,1.25,6.34],[2.21,.14,7.91],iron);
  rod([0,1.86,2.58],[0,1.86,6.59],.72,.72,0x444a47,20);
  for(const z of [2.64,3.5,4.78,6.14])
    rod([0,1.86,z],[0,1.86,z+.06],.74,.74,iron,20,false);
  rod([0,1.86,2.59],[0,1.86,2.46],.69,.64,iron,20);
  rod([0,1.86,2.46],[0,1.86,2.38],.44,.37,0x3d413d,16);
  rod([0,1.86,2.38],[0,1.86,2.34],.12,.12,brass,12);
  if(full)for(let i=0;i<10;i++) {
    const t=i*Math.PI/5;
    const x=.51*Math.sin(t), y=1.86+.51*Math.cos(t);
    rod([x,y,2.46],[x,y,2.41],.033,.033,steel,6);
  }
  lathe([0,2.45,3.07],[[0,.24],[.16,.19],[1.27,.22],[1.3,.25],[1.36,.25],[1.36,0]],iron);
  lathe([0,2.4,5.69],[[0,.48],[.19,.36],[.65,.36],[.82,.29],[.91,.12],[.91,0]],iron);
  lathe([0,2.4,5.69],[[.59,.37],[.65,.37]],brass);
  box([0,2.81,2.51],[.56,.69,.56],iron);
  rod([0,2.87,2.24],[0,2.87,2.19],.27,.27,brass,16);
  rod([0,2.87,2.18],[0,2.87,2.15],.22,.2,0xffeacc,16);
  lathe([0,2.61,4.36],[[0,.19],[.1,.13],[.26,.1],[.3,0]],brass,12);
  if(open) {
    // the cab open at its side windows: the lower sides, the front and back plates, a floor
    box([0,1.31,7.19],[2.3,.08,1.85],0x3a2c22);
    for(const s of [-1,1]) {
      box([s*1.16,1.78,7.19],[.06,1.02,1.91],green);
      for(const z of [6.27,8.11]) box([s*1.16,2.85,z],[.06,1.12,.1],green);
    }
    box([0,2.31,6.265],[2.38,2.08,.07],green);
    box([0,2.31,8.115],[2.38,2.08,.07],green);
  } else box([0,2.31,7.19],[2.38,2.08,1.91],green);
  box([0,3.39,7.19],[2.58,.11,2.27],iron);
  box([0,2.01,9.28],[2.23,1.68,2.3],green);
  box([0,2.85,9.28],[2.29,.1,2.33],iron);
  for(const s of [-1,1]) {
    box([s*1.13,.62,3.02],[.39,.39,1.18],iron);
    rod([s*.97,.76,2.46],[s*.97,.76,3.51],.26,.26,iron,12);
    bar([s*.97,.68,3.5],[s*.97,.68,5.65],.068,steel);
    for(const d of [4.1,5.65])rod([s*.78,.68,d],[s*1.05,.68,d],.091,.091,brass,8);
    bar([s*.78,1.93,2.56],[s*.78,1.93,6.32],.032,brass);
    for(const z of [2.75,4.7,6.12])bar([s*.78,1.26,z],[s*.78,1.95,z],.03,iron);
    box([s*.95,2.79,6.22],[.4,.84,.06],glass);
    if(!open) for(const z of [6.84,7.58])box([s*1.2,2.8,z],[.06,.89,.61],glass);
    box([s*1.2,2.29,7.19],[.07,.07,1.88],brass);
    box([s*.89,.61,8.83],[.18,.23,2.39],iron);
    box([s*1.12,2,9.28],[.05,1.33,1.89],iron);
    box([s*1.15,2,9.28],[.03,1.26,1.82],green);
  }
  }

  function coach(z) {
    const half=width/2, end=length/2, cabin=end-1.02;
    box([0,.67,z],[width-.07,.26,length],iron);
    box([0,.71,z-end-.23],[.22,.16,.57],iron);
    if(open) {
      // July: the sashes raised. Walls below and above the window line, piers between, ends,
      // a floor and the cross seats inside (a reconstruction, L-1893-rail-runs-4414).
      const pitch=2*cabin/14;
      box([0,.84,z],[width-.1,.08,2*cabin],0x5a3c28);
      for(const s of [-1,1]) {
        box([s*(half-.03),1.255,z],[.06,.91,2*cabin],oak);
        box([s*(half-.03),3.005,z],[.06,.35,2*cabin],oak);
        for(let j=0;j<=14;j++) box([s*(half-.03),2.27,z-cabin+j*pitch],[.06,1.12,.12],oak);
        // T-4414: each end's door stands open onto its platform (riders step off and on), the
        // end wall either side of the doorway and over it
        for(const q of [-1,1]) box([q*(half+.44)/2,1.99,z+s*cabin],[half-.44,2.38,.06],oak);
        box([0,3.12,z+s*cabin],[.88,.12,.06],oak);
      }
      for(const b of coachSeats(length)) for(const s of [-1,1]) {
        box([s*.8,1.2,z+b],[.9,.09,.44],0x7b4a2c);
        box([s*.8,1.55,z+b+.24],[.9,.62,.05],0x7b4a2c);
        box([s*.8,.99,z+b],[.06,.36,.06],iron);
      }
    } else box([0,1.99,z],[width,2.38,2*cabin],oak);
    // Curved clerestory over the centre. Low eaves pass beneath the
    // projecting station canopy without entering the platform.
    const section=[[-half,3.26],[-.8,3.4],[-.8,3.58],[-.43,3.75],[0,height],
      [.43,3.75],[.8,3.58],[.8,3.4],[half,3.26]];
    for(let i=1;i<section.length;i++) {
      const point=(j,s)=>[...section[j],z+s*end];
      quad(point(i-1,-1),point(i-1,1),point(i,1),point(i,-1),i===2||i===7?glass:roof);
      for(const s of [-1,1])tri(point(i-1,s),point(i,s),[0,3.26,z+s*end],roof);
    }
    box([0,3.21,z],[width,.1,length],roof);
    for(const s of [-1,1]) {
      const truck=z+s*(end-2.53);
      for(const d of [-.87,.87])axle(truck+d,.36);
      for(const x of [-.87,.87])box([x,.44,truck],[.14,.19,2.28],iron);
      const door=z+s*cabin, gate=z+s*(end-.09);
      if(open) {
        // swung back flat against the end wall, on the platform side of it
        box([.88,1.95,door+s*.07],[.86,2.22,.05],0x4c3424);
        box([.88,2.35,door+s*.1],[.67,1.02,.04],glass);
      } else {
        box([0,1.95,door],[.88,2.22,.08],0x4c3424);
        box([0,2.35,door+s*.05],[.67,1.02,.06],glass);
      }
      for(const x of [-1.16,-.34,.34,1.16])box([x,1.97,gate],[.064,2.39,.07],iron);
      for(const h of [1.33,1.76])box([0,h,gate],[2.37,.045,.056],brass);
      box([s*half,1.65,z],[.11,.083,2*cabin],trim);
      box([s*half,2.98,z],[.072,.04,2*cabin],brass);
      const pitch=2*cabin/14;
      for(let j=0;j<14;j++) {
        const at=z-cabin+(j+.5)*pitch;
        if(!open) box([s*(half+.012),2.27,at],[.04,1.12,pitch-.12],glass);
        if(full) {
          box([s*(half+.042),2.51,at],[.034,.054,pitch-.07],trim);
          box([s*(half+.012),1.22,at],[.036,.62,pitch-.09],0x613521);
          box([s*.804,3.48,at],[.027,.18,.061],roof);
        }
      }
    }
  }
  for(const z of coaches)coach(z);
  return geometry();
}

/** T-4414: the cross seats of an open coach, offsets from its centre, all facing the engine (-z). */
export const coachSeats=length=>{
  const cabin=length/2-1.02, n=13, out=[];
  for(let k=0;k<n;k++) out.push(-cabin+.6+k*(2*cabin-1.2)/(n-1));
  return out;
};
/** T-4414: one wheelset alone, its axle at the origin, so it turns as the train runs. */
export function alleyWheelset(r,driver,full) {
  const {rod,geometry}=sculpture();
  const iron=0x2c3030, steel=0x85867d, brass=0xc09c56;
  rod([-.81,0,0],[.81,0,0],.1,.1,iron);
  for(const side of [-1,1]) {
    const at=x=>[side*x,0,0];
    rod(at(.66),at(.78),r,r,steel,full?16:8);
    rod(at(.78),at(.8),r*.9,r*.9,iron,full?16:8);
    // the spokes, so the turning shows (a plain disc reads as still)
    const n=driver?6:4;
    for(let k=0;k<n;k++) {
      const a=Math.PI*k/n,y=.84*r*Math.cos(a),d=.84*r*Math.sin(a);
      rod([side*.81,-y,-d],[side*.81,y,d],driver?.026:.022,driver?.026:.022,driver?steel:iron,6,false);
    }
    if(driver) rod(at(.8),at(.89),.114,.114,brass,8);
  }
  return geometry();
}
