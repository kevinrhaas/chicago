// SPDX-License-Identifier: GPL-3.0-or-later
// Lion Fountain at the head of the South Canal. See GRAND-BASIN.md for
// Jackson's south elevation and the reverse view from Machinery Hall.
// +Z faces up the canal, toward the Grand Basin. Heights start at water.
import { lettering } from './fair-signs-1893.js';

const {sin, cos, PI} = Math;
const STONE='#d4bda1', CUT='#baa285', LIP='#ebd7b9', DARK='#927a60';
const MANE='#877466', FUR='#a59179', CHISEL='#c3ac8b', SHADE='#594e46';
const signs=[-1,1];

function frame(a) {
  const s=sin(a), c=cos(a);
  return (x,y,z) => [c*x+s*z, y, c*z-s*x];
}

// A crouched hindquarter and a high chest, with forepaws hanging over the
// edge of the top course. The head turns slightly toward one shoulder.
function lion(g,light,a) {
  const at=frame(a);
  const mass=(x,y,z,w,h,d,tint,pitch=0)=>
    g.oval(at(x,y,z),[w,h,d],tint,light?6:10,light?4:6,[pitch,a,0,'YXZ']);
  const link=(p,q,r,t,tint)=>g.rod(at(...p),at(...q),r,t,tint,light?5:7,false);
  mass(0,2.15,3.45,.39,.42,.94,FUR);
  mass(0,2.12,2.85,.4,.38,.46,FUR);
  mass(0,2.48,4.03,.47,.69,.5,MANE,.14);
  mass(0,2.98,4.12,.44,.46,.42,MANE);
  mass(.06,2.99,4.34,.32,.34,.29,FUR);
  mass(.10,2.83,4.56,.21,.14,.2,CHISEL);
  mass(.10,2.72,4.52,.18,.105,.18,FUR);
  mass(.11,2.94,4.69,.105,.066,.07,SHADE);
  for (const s of signs) {
    mass(.31*s,2.07,2.95,.19,.32,.36,FUR);
    mass(.34*s,1.92,3.22,.14,.12,.33,FUR);
    const elbow=[.30*s,2.09,3.89], wrist=[.22*s,1.89,4.72];
    link(elbow,wrist,.165,.098,FUR);
    mass(.22*s,1.81,4.75,.126,.132,.15,CHISEL,.58);
    mass(.34*s,3.28,4.20,.093,.13,.12,MANE);
    if (light) continue;
    mass(.06+.15*s,3.01,4.57,.052,.032,.043,SHADE);
    link([.08+.085*s,3.055,4.57],[.06+.23*s,3.095,4.50],.04,.052,CHISEL);
    for (const dx of [-.071,0,.071]) mass(.22*s+dx,1.76,4.84,.052,.085,.071,FUR);
    mass(.1+.09*s,2.84,4.68,.091,.068,.064,FUR);
    for (let i=0;i<4;i++) {
      mass(s*(.16+.11*sin(i)),2.60-i*.126,4.41-i*.046,.133,.133,.12,i%2?MANE:FUR,.65);
    }
    // Splayed locks run down the cheek and over the shoulder.
    for (let i=0;i<6;i++) {
      const v=i*.16;
      mass(s*(.31+.1*sin(PI*v)),3.10-.78*v,4.27-.22*v,.125,.25,.19,
        i%2?MANE:FUR,.48);
      link([.20*s,2.94-v,4.44],[.33*s,2.70-v*.77,4.36],.105,.024,FUR);
    }
  }
}

function eagle(g,light,a) {
  const at=frame(a);
  const body=(x,y,z,w,h,d,tint,pitch=0)=>
    g.oval(at(x,y,z),[w,h,d],tint,light?6:9,light?4:6,[pitch,a,0,'YXZ']);
  body(0,5.81,1.48,.26,.26,.26,STONE);
  body(0,6.27,1.47,.175,.33,.2,LIP,.45);
  body(0,6.52,1.67,.118,.12,.135,STONE);
  g.rod(at(0,6.54,1.75),at(0,6.45,1.9),.069,.006,DARK,5,false);
  for (const s of signs) {
    const shoulder=at(s*.12,6.43,1.6), bend=at(s*.35,6.51,1.43);
    const tip=at(s*.63,6.10,1.04), root=at(s*.09,6.1,1.38);
    g.quad(shoulder,bend,tip,root,STONE);
    if (!light) for (let i=0;i<4;i++) {
      g.rod(at(s*(.135+i*.062),6.42,1.50-.024*i),at(s*(.30+i*.103),5.99+i*.035,1.04),
        .06,.024,i%2?CUT:LIP,4,false);
    }
  }
}

function podium(g,light) {
  // The stepped outer ring meets the water. Distinct levels avoid coplanar
  // surfaces where it meets the four projecting lion pedestals.
  const profile=[[-.45,7.3]];
  for (let i=0;i<4;i++) {
    const y=.14+i*.145, r=7.3-i*.33;
    profile.push([y,r],[y,i===3?0:r-.33]);
  }
  g.lathe([0,0,0],profile,STONE,light?32:64);
  const count=light?6:12;
  for (let side=0;side<4;side++) {
    const yaw=side*PI/2, face=frame(yaw), corner=frame(yaw+PI/4);
    // Each elevation curves inward between two lions. Six courses and
    // one flat cap follow that same cove, including the narrow nosings.
    for (let i=0;i<count;i++) {
      const pos=(j,t)=>{
        const u=j/count*2-1;
        const r=5.07-.092*t;
        const x=u*(r-.65)/Math.SQRT2;
        const z=(r+.65)/Math.SQRT2-1.42*(1-u*u);
        return face(x,.57+.205*t,z);
      };
      for (let j=0;j<6;j++) {
        const p=pos(i,j), q=pos(i+1,j), r=pos(i+1,j+1), s=pos(i,j+1);
        const top=[p[0],s[1],p[2]], end=[q[0],r[1],q[2]];
        g.quad(p,q,end,top,CUT);
        g.quad(top,end,r,s,LIP);
      }
      g.tri(pos(i,6),pos(i+1,6),[0,1.8,0],STONE);
    }
    for (let j=0;j<6;j++) {
      const end=5.07-.092*j;
      g.box(corner(0,.6725+.205*j,end/2),[1.30,.205,end],CUT,yaw+PI/4);
    }
    lion(g,light,yaw+PI/4);
    // Low circular trough and posts, repeated between each pair of lions.
    const p=face(0,0,4.37), n=light?12:24;
    g.lathe(p,[[.56,1.36],[.74,1.36],[.74,1.25],[.66,1.25]],CUT,n);
    g.lathe(p,[[.66,1.25],[.66,0]],'#587775',n);
    for (let i=-2;i<=2;i++) {
      const angle=i*.64;
      g.lathe(face(1.48*sin(angle),0,4.37+1.48*cos(angle)),
        [[.57,.108],[.93,.108],[.99,.13],[1.06,0]],LIP,light?5:8);
    }
  }
}

export function drawLionFountain(g,light) {
  podium(g,light);
  for (const [lo,hi,w,tint] of [
    [1.77,2.07,3.53,CUT],[2.07,2.21,3.37,LIP],[2.21,4.91,3.1,STONE],
    [4.91,5.03,3.26,CUT],[5.03,5.21,3.58,LIP],[5.21,5.39,3.39,CUT],[5.39,5.63,3.14,STONE]
  ]) g.box([0,(lo+hi)/2,0],[w,hi-lo,w],tint);
  const tip=60*.3048;
  for (let i=0;i<4;i++) {
    const a=i*PI/2, p=frame(a), corner=frame(a+PI/4);
    // Taper the shaft to a short pyramid below the round finial.
    g.quad(p(-.86,5.63,.86),p(.86,5.63,.86),p(.47,17.17,.47),p(-.47,17.17,.47),STONE);
    g.tri(p(-.47,17.17,.47),p(.47,17.17,.47),[0,17.45,0],LIP);
    eagle(g,light,a+PI/4);
    // Recessed inscription panel. The surviving views distinguish the frame.
    g.box(p(0,3.57,1.58),[1.93,2.38,.09],DARK,a);
    g.box(p(0,3.57,1.64),[1.82,2.27,.05],LIP,a);
    g.box(p(0,3.57,1.68),[1.67,2.12,.04],STONE,a);
    // Scrolls carry the upper cornice on the diagonal.
    g.box(corner(0,2.25,2.15),[1.08,.9,1.45],STONE,a+PI/4);
    g.box(corner(0,3.54,1.82),[.84,1.94,.78],STONE,a+PI/4);
    const scroll=[[2.72,2.49,.50],[2.89,2.63,.42],[3.25,2.58,.38],
      [3.63,2.26,.31],[4.12,2.10,.20],[4.31,2.26,.24]];
    for (let j=1;j<scroll.length;j++) {
      const [y,z,r]=scroll[j-1], [h,d,w]=scroll[j];
      g.rod(corner(0,y,z),corner(0,h,d),r,w,STONE,light?6:10,false);
      if (!light) g.oval(corner(0,h,d),[w,w,w],STONE,8,4);
    }
    for (const [y,z,r] of [scroll[0],scroll.at(-1)]) {
      g.rod(corner(-.49,y,z),corner(.49,y,z),r,r,LIP,light?8:14);
      if (!light) for (const s of signs) for (const step of [1,2,3]) {
        const x=.485+.022*(step-1), radius=r*(1-.24*step);
        g.rod(corner(s*x,y,z),corner(s*(x+.027),y,z),radius,radius,step%2?CUT:STONE,12);
      }
    }
    if (light) continue;
    // Jackson looks north from the Colonnade. Only the facing tablet is
    // legible. Preserve the historical wording and the split words.
    if (i===2) {
      const face=(tint,...points)=>g.quad(...points.map(v=>p(...v)),tint);
      const lines=['FOUR HUNDRED YEARS','AFTER THE DISCOVERY','OF THIS CONTINENT BY',
        'CHRISTOPHER COLUMBUS','THE NATIONS OF THE WORLD','UNITE ON THIS SPOT TO',
        'COMPARE IN FRIENDLY EMU','LATION THEIR ACHIEVEMENTS','IN ART SCIENCE MANUFAC',
        'TURES AND AGRICULTURE'];
      lines.forEach((text,j)=>lettering(face,text,0,4.32-.175*j,1.708,1.55,.126,DARK));
    }
    // Suspended garlands on the ledge under the shaft.
    for (let j=0;j<=14;j++) {
      const u=(j-7)/7;
      g.oval(p(u,5.59+.28*u*u,1.11+.51*(1-u*u)),[.11,.11,.11],j%2?LIP:CUT,5,3);
    }
  }
  g.lathe([0,0,0],[[17.35,.09],[17.52,.19],[17.59,.10],[tip,0]],DARK,10);
}
