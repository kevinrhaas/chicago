// SPDX-License-Identifier: GPL-3.0-or-later
// T-4711. Handy, Official Directory, pp. 193, 204. See TELEGRAPH-OFFICE.md.
// X to the visitor's right when entering from the Basin recess, depth
// into Pavilion A. The caller has turned the building frame half a turn.
import { lettering } from './fair-signs-1893.js';

export function telegraphOffice(spec, walk, datum, x, z,
  {block, panel, facet, course, light, plaster, recess, top, jamb}) {
  const oak=0x9b673b, trim=0xc58f58, walnut=0x543627, shadow=0x352721;
  const brass=0xd7a451, iron=0x232528, paper=0xf3e5bc;
  const level=.14, height=2.77, back=21.5, side=5.46, clear=1.14;
  const box=(u,d,y,w,h,t,c)=>block(x+u,y,z-d,w,h,t,c);
  const face=(u,d,y,w,h,c)=>panel(x+u,y,z-d,w,h,c);
  const wall=(l,r,d,b,t,c)=>face((l+r)/2,d,(b+t)/2,r-l,t-b,c);
  const slot=spec.dimensions_m.pavilion;
  const left=-spec.span_m/2-x;
  wall(left-.2,-clear,-.2,0,top,plaster);
  wall(clear,left+slot+.2,-.2,0,top,plaster);
  wall(-clear,clear,-.2,2.8,top,plaster);
  // Plate 23 keeps the arched sash over a divided, low opening. Use
  // its center light as a doorway and retain the two narrow side lights.
  box(0,-.17,2.60,2*clear,.4,.29,walnut);
  lettering(facet,'WESTERN UNION',x,2.50,z+.322,2.08,.19,paper,'roman');
  for (const s of [-1,1]) {
    face(s*(clear+jamb)/2,-.26,1.49,jamb-clear,1.91,recess);
    box(s*1.757,-.248,1.49,.34,1.91,.11,plaster);
    box(s*clear,.09,1.27,.14,2.26,.81,walnut);
    box(s*clear,-.32,1.27,.075,2.26,.04,trim);
    face(s*(1.927+jamb)/2,-.27,1.43,.092,1.81,oak);
    face(s*(1.927+jamb)/2,-.28,1.65,jamb-1.927,.09,oak);
  }
  box(0,-.16,.091,2*clear,.098,.5,brass);

  // Inner surfaces. Keep the whole slice east of the rotunda and
  // within the 84-foot corner room. The remaining space stays closed.
  box(0,back/2,level/2,2*side,level,back,0xab8258);
  box(0,back/2,height+.05,2*side,.10,back,0xcebc9d);
  for (const s of [-1,1]) {
    box(s*(side+.05),back/2,1.45,.10,2.66,back,0xb89871);
    box(s*(side-.018),back/2,.65,.036,1.02,back,oak);
    box(s*(side-.04),back/2,1.17,.08,.072,back,walnut);
    box(s*(side+clear)/2,.24,1.45,side-clear,2.66,.4,oak);
    // Inner sash faces, seen when leaving the office.
    box(s*2.762,.45,1.49,1.69,1.91,.024,0x747271);
    box(s*2.762,.47,1.43,.092,1.81,.02,oak);
    box(s*2.762,.48,1.65,1.69,.09,.02,oak);
    box(s*clear,.27,2.56,.18,.42,.55,walnut);
    for (let i=0;i<6;i++) {
      const d=1.5+3.69*i;
      box(s*(side-.04),d,1.45,.08,2.62,.16,walnut);
    }
  }
  box(0,.26,2.59,2*clear,.40,.47,oak);
  box(0,3.734,level+.001,2*side,.002,.55,0x684634);
  for(let i=0;i<6;i++)box(0,1.5+3.69*i,2.70,2*side,.135,.16,oak);
  if(!light)for(let i=1;i<19;i++)box(0,i*.2,level+.001,2*side,.002,.005,walnut);
  wall(-side,side,back,level,height,0x745437);
  // A closed service door at the end of the staff aisle. The directory
  // names messengers but gives neither an exit plan nor a public route.
  face(0,back-.02,1.21,1.26,2.14,shadow);
  for (const y of [.68,1.72]) face(0,back-.04,y,1.08,.91,oak);
  box(.41,back-.08,1.13,.08,.08,.09,brass);

  // Four separate oak filing counters. Sunken panels, raised ink
  // stands and message forms flank a handoff at writing height.
  for(const u of [-3.45,-1.15,1.15,3.45]){
    box(u,4.08,.589,2.22,.898,.72,oak);
    box(u,4.08,.212,2.26,.144,.78,walnut);
    box(u,4.08,1.068,2.29,.08,.89,walnut);
    for(const s of [-1,1]) {
      const a=u+s*.523;
      face(a,3.71,.65,.90,.57,walnut);
      face(a,3.7,.65,.835,.5,trim);
      face(a,3.69,.65,.766,.437,oak);
    }
    box(u-.49,3.91,1.13,.45,.044,.32,paper);
    box(u+.49,3.97,1.127,.238,.038,.144,iron);
    course(x+u+.49,z-3.97,1.146,.06,1.207,.047,brass,light?6:10,true);
    course(x+u+.49,z-3.97,1.207,.034,1.2285,.034,iron,light?6:10,true);
    box(u+.255,3.87,1.116,.197,.016,.016,oak);
    if(!light) {
      box(u-.49,3.994,1.154,.407,.004,.009,shadow);
      for(let j=0;j<4;j++)box(u-.49,3.82+j*.041,1.154,.407,.004,.003,walnut);
      box(u-.49,4.034,1.154,.17,.004,.02,walnut);
    }
  }
  for(let k=-2;k<=2;k++){
    const u=k*2.3;
    box(u,4.36,1.35,.11,2.42,.11,oak);
    box(u,4.36,1.15,.16,.08,.16,brass);
    box(u,4.36,2.275,.19,.15,.19,trim);
  }
  box(0,4.36,2.46,9.42,.28,.22,walnut);
  lettering(facet,'TELEGRAPH',x,2.373,z-4.24,2.26,.176,paper,'roman');
  // Closed oak wickets separating the customer space from the staff.
  for(const s of [-1,1]) {
    box(s*5,4.36,.62,.91,.90,.09,oak);
    box(s*5,4.36,1.09,.91,.078,.13,walnut);
    face(s*5,4.30,.63,.73,.65,trim);
  }
  // Room for 72 operators, spaced in nine rows of eight. Two banks
  // leave a through aisle. Only the nearest keys need separate fittings.
  for(let i=0;i<9;i++) {
    const d=6.12+1.725*i;
    for(const s of [-1,1]){
      const bank=s*2.82;
      box(bank,d,.88,4.29,.084,.77,walnut);
      box(bank,d,.49,4.16,.70,.52,oak);
      if (!light) {
        box(bank,d,.205,4.19,.13,.56,shadow);
        box(bank,d+.90,1.34,4.32,.022,.022,shadow);
        for (const end of [-1,1]) box(bank+end*2.14,d+.90,1.455,.025,2.63,.025,walnut);
      }
      for(let j=0;j<4;j++){
        const a=bank+(j-1.5)*1.045;
        box(a,d+.71,1.003,.42,.405,.075,walnut);
        if (!light || i===0) {
          box(a,d+.71,.669,.08,.34,.075,walnut);
          box(a,d+.60,.36,.425,.44,.30,shadow);
        } else box(a,d+.71,.47,.33,.66,.14,shadow);
        box(a,d-.04,.94,.80,.036,.43,trim);
        box(a-.12,d-.02,.965,.34,.014,.26,paper);
        box(a+.21,d+.01,.993,.207,.07,.14,iron);
        if(i===0 || (!light && i===1)){
          // Straight key lever, knob, pivot and paired sounder coils.
          box(a-.29,d-.04,.984,.102,.052,.155,iron);
          box(a-.29,d-.04,1.026,.026,.032,.073,brass);
          box(a-.29,d-.04,1.055,.024,.026,.162,brass);
          course(x+a-.29,z-d-.035,1.068,.025,1.092,.028,iron,6,true);
          for(const t of [-1,1])course(x+a+.21+t*.052,z-d-.01,1.028,.041,1.122,.041,walnut,6,true);
          box(a+.21,d+.01,1.134,.161,.024,.035,brass);
        }
      }
    }
  }

  if(walk){
    const angle=-spec.bearing_deg*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
    const at=(u,d)=>[spec.e-(x+u)*c-(z-d)*s,spec.n+(z-d)*c-(x+u)*s];
    const part=spec.footprints[0], outline=part.pts;
    // The registered north return of Pavilion A is segment 14–15.
    const door=clear-.07;
    const path=[...outline.slice(0,15),at(door,-.2),at(door,.5),at(side-.09,.5),
      at(side-.09,3.62),at(-side+.09,3.62),at(-side+.09,.5),at(-door,.5),at(-door,-.2),
      ...outline.slice(15),outline[0]];
    walk.walls.set(part,path.slice(1).map((b,i)=>({a:path[i],b})));
    walk.decks.push({id:spec.id+':telegraph',kind:'terrace',y:datum+level,noFall:true,
      pts:[at(-side,0),at(side,0),at(side,3.67),at(-side,3.67)]});
  }
}
