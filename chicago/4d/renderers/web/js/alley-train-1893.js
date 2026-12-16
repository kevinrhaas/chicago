// SPDX-License-Identifier: GPL-3.0-or-later
// South Side Elevated, pre-electrification. Origin on the rail head at
// Congress. The headlight faces north (-z), into the terminal stub.
import { sculpture } from './basin-mesh.js';

export function alleyTrain(train,full) {
  const {coaches,coach_length_m:length,coach_height_m:height,coach_width_m:width}=train;
  const {box,rod,quad,tri,lathe,geometry}=sculpture();
  const iron=0x2c3030, steel=0x85867d, green=0x24433d, brass=0xc09c56;
  const oak=0x73402a, trim=0xd4ac71, glass=0x344954, roof=0x5e5c52;
  const bar=(a,b,r,color=iron)=>rod(a,b,r,r,color,6,false);
  function axle(z,r,driver=false) {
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
  box([0,2.31,7.19],[2.38,2.08,1.91],green);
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
    for(const z of [6.84,7.58])box([s*1.2,2.8,z],[.06,.89,.61],glass);
    box([s*1.2,2.29,7.19],[.07,.07,1.88],brass);
    box([s*.89,.61,8.83],[.18,.23,2.39],iron);
    box([s*1.12,2,9.28],[.05,1.33,1.89],iron);
    box([s*1.15,2,9.28],[.03,1.26,1.82],green);
  }

  function coach(z) {
    const half=width/2, end=length/2, cabin=end-1.02;
    box([0,.67,z],[width-.07,.26,length],iron);
    box([0,.71,z-end-.23],[.22,.16,.57],iron);
    box([0,1.99,z],[width,2.38,2*cabin],oak);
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
      box([0,1.95,door],[.88,2.22,.08],0x4c3424);
      box([0,2.35,door+s*.05],[.67,1.02,.06],glass);
      for(const x of [-1.16,-.34,.34,1.16])box([x,1.97,gate],[.064,2.39,.07],iron);
      for(const h of [1.33,1.76])box([0,h,gate],[2.37,.045,.056],brass);
      box([s*half,1.65,z],[.11,.083,2*cabin],trim);
      box([s*half,2.98,z],[.072,.04,2*cabin],brass);
      const pitch=2*cabin/14;
      for(let j=0;j<14;j++) {
        const at=z-cabin+(j+.5)*pitch;
        box([s*(half+.012),2.27,at],[.04,1.12,pitch-.12],glass);
        if(full) {
          box([s*(half+.042),2.51,at],[.034,.054,pitch-.07],trim);
          box([s*(half+.012),1.22,at],[.036,.62,pitch-.09],0x613521);
          box([s*.804,3.48,at],[.027,.18,.061],roof);
        }
      }
    }
  }
  for(let j=0;j<coaches;j++)coach(10.86+length/2+j*(length+.44));
  return geometry();
}
