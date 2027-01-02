// SPDX-License-Identifier: GPL-3.0-or-later
// Lion Fountain at the head of the South Canal. See GRAND-BASIN.md for
// Jackson's south elevation and the reverse view from Machinery Hall.
// +Z faces up the canal, toward the Grand Basin. Heights start at water.
import { lettering } from './fair-signs-1893.js';
import { roundCount } from './columbian-fountain-1893.js';
import { Vector3, Matrix4, Euler } from 'three';

const {sin, cos, PI} = Math;
const STONE='#e0d3bf', CUT='#cdbfa8', LIP='#efe3cd', DARK='#927a60';
const MANE='#877466', FUR='#a59179', CHISEL='#c3ac8b', SHADE='#594e46';
const signs=[-1,1];

function frame(a) {
  const s=sin(a), c=cos(a);
  return (x,y,z) => [c*x+s*z, y, c*z-s*x];
}

// Sweep a taper along a curved lock. Every lock descends, with the same
// lateral axis throughout so the short sections meet at their seams.
// T-4576: the lock is one lofted skin (shared vertices, so it shades as a
// single carved strand, not five flat strips) on eight sides and seven
// sections, where it had five and five. Light draws no locks.
function lock(g,at,root,bend,tip,radius,tint) {
  const dx=tip[0]-root[0], dy=tip[1]-root[1], dz=tip[2]-root[2];
  const length=Math.hypot(dx,dy,dz), planar=Math.hypot(dx,dy);
  const slices=[.5,.86,1,.97,.8,.5,.04], n=8;
  g.loft(slices.map((k,i)=>{
    const t=i/(slices.length-1), r=k*radius;
    const [x,y,z]=root.map((v,k)=>v*(1-t)**2+2*bend[k]*t*(1-t)+tip[k]*t*t);
    return Array.from({length:n},(_,j)=>{
      const u=r*cos(2*PI*j/n)/planar, v=r*sin(2*PI*j/n)/length;
      return at(x-u*dy-dx*dz*v/planar,y+u*dx-dy*dz*v/planar,z+v*planar);
    });
  }),tint);
}

// From the Colonnade the mane falls in sweeps from the temples, overlaps
// the shoulders and parts above two bent forelegs. Taper each carved lock
// along its own curve rather than piling spherical tufts over the head.
function lion(g,light,a) {
  const at=frame(a);
  // T-4576: every mass and limb takes the sides its girth needs (roundCount,
  // T-4570), where they were nine-sided ovals and seven-sided rods.
  const mass=(x,y,z,w,h,d,tint,pitch=0)=>
    g.oval(at(x,y,z),[w,h,d],tint,...roundCount(Math.max(w,h,d),light?6:9,light?3:5,light),[pitch,a,0,'YXZ']);
  const link=(p,q,r,t,tint)=>g.rod(at(...p),at(...q),r,t,tint,roundCount(Math.max(r,t),light?5:7,0,light)[0],false);
  // Smoothly taper from the rump to the heavy chest.
  mass(0,2.15,3.44,.39,.40,.91,FUR);
  mass(0,2.1,2.86,.4,.36,.45,FUR);
  mass(0,2.43,4.00,.43,.64,.53,MANE,.19);
  mass(0,2.93,4.10,.43,.45,.42,MANE);
  // Low forehead, sloping nasal ridge, muzzle pads and a separate chin.
  mass(.025,2.96,4.36,.29,.31,.30,FUR,.18);
  mass(.04,2.93,4.57,.129,.128,.22,CHISEL,.43);
  mass(.04,2.72,4.60,.164,.104,.178,CHISEL);
  mass(.04,2.795,4.69,.158,.038,.089,SHADE);
  const nose=(x,y,z)=>at(.04+x,2.89+y,4.79+z);
  g.tri(nose(-.108,.037,-.016),nose(.108,.037,-.016),nose(0,-.053,0),SHADE);
  for (const s of signs) {
    g.tri(nose(.108*s,.037,-.016),nose(.09*s,.055,-.106),nose(0,-.053,0),MANE);
    mass(.04+.09*s,2.845,4.651,.108,.077,.118,FUR);
    mass(.31*s,2.07,2.95,.19,.34,.36,FUR);
    mass(.34*s,1.91,3.22,.14,.12,.33,FUR);
    const elbow=[.33*s,1.99,3.89], wrist=[.205*s,1.91,4.61];
    mass(.318*s,2.17,3.99,.186,.294,.245,FUR);
    link(elbow,wrist,.145,.101,FUR);
    link(wrist,[.193*s,1.749,4.79],.102,.105,FUR);
    mass(.193*s,1.747,4.785,.129,.123,.135,CHISEL,.62);
    mass(.307*s,3.187,4.131,.092,.111,.094,FUR);
    mass(.027+.13*s,3.075,4.574,.111,.043,.05,FUR,.26);
    if (light) {
      // Keep the socket and brow distinct even on the small silhouette.
      const x=.027+.146*s;
      g.quad(at(x-.05,3.012,4.598),at(x,2.99,4.606),
        at(x+.05,3.012,4.598),at(x,3.043,4.606),SHADE);
      continue;
    }
    mass(.028+.148*s,3.015,4.579,.056,.022,.024,SHADE);
    link([.027+.092*s,2.94,4.595],[.023+.205*s,3.004,4.502],.058,.071,FUR);
    for (const dx of [-.069,0,.069]) mass(.193*s+dx,1.68,4.854,.048,.083,.067,FUR);

    // Layer the crest, whisker pads, side locks and chest without an
    // exposed seam between the shoulder and mane.
    lock(g,at,[0,3.26,4.28],[s*.236,3.444,4.26],[s*.391,3.04,4.24],.108,FUR);
    for (let i=0;i<7;i++) {
      const v=i/6, y=3.18-.88*v+.032*sin(i*2.7+s);
      const start=[s*(.17+.13*sin(PI*v)),y+.075,4.18-.21*v];
      const mid=[s*(.515+.076*sin(PI*v)),y-.077,4.53-.42*v];
      const end=[s*(.111+.042*sin(i*5)),y-.352-.041*v,4.445-.15*v];
      lock(g,at,start,mid,end,.114,i%2?FUR:'#98826d');
    }
    for (let i=0;i<4;i++) {
      const v=i/3;
      const start=[(.11+.19*v)*s,3.27-.25*v,4.06];
      const bend=[(.45+.137*v)*s,3.08-.531*v,3.79-.074*v];
      lock(g,at,start,bend,[.176*s,2.49-.33*v,3.694-.157*v],.123,FUR);
    }
    for (let i=0;i<4;i++) {
      const y=2.69-.145*i, z=4.55-.031*i;
      lock(g,at,[.204*s,y,4.31-.06*i],[.12*s,y-.139,z+.09],
        [.023*s,y-.348,z-.112],.086,i%2?FUR:MANE);
    }
  }
}

// A feather: a flat oval run from a to b, thin through the wing (`normal`)
// and broad across it, so a fan of them overlaps like carved plumage.
function feather(g,a,b,normal,broad,thin,tint) {
  const A=new Vector3(...a), dir=new Vector3(...b).sub(A), len=dir.length();
  dir.divideScalar(len);
  const z=new Vector3().crossVectors(normal,dir).normalize();
  const x=new Vector3().crossVectors(dir,z);
  const e=new Euler().setFromRotationMatrix(new Matrix4().makeBasis(x,dir,z),'XYZ');
  g.oval(A.addScaledVector(dir,len/2).toArray(),[thin,len*.56,broad],tint,8,4,[e.x,e.y,e.z,'XYZ']);
}

// T-4576: the eagle stood on a nine-sided globe with five round sticks for
// each wing. The globe and body are turned round (roundCount), the beak
// hooks, and each wing is a rounded arm carrying a fan of flat primaries
// under a shorter row of coverts, on the same shoulder, bend and tip.
function eagle(g,light,a) {
  const at=frame(a);
  const body=(x,y,z,w,h,d,tint,pitch=0)=>
    g.oval(at(x,y,z),[w,h,d],tint,...roundCount(Math.max(w,h,d),light?6:9,light?3:5,light),[pitch,a,0,'YXZ']);
  body(0,5.85,1.51,.305,.305,.305,STONE);
  body(0,6.39,1.51,.171,.35,.195,LIP,.30);
  body(0,6.68,1.66,.105,.117,.127,STONE);
  if (light) g.rod(at(0,6.68,1.75),at(0,6.58,1.91),.06,.006,DARK,5,false);
  else {
    g.rod(at(0,6.685,1.75),at(0,6.632,1.872),.058,.034,DARK,8,false);
    g.rod(at(0,6.632,1.872),at(0,6.566,1.905),.034,.004,DARK,8,false);
  }
  const out=new Vector3(...at(0,0,1));
  for (const s of signs) {
    const shoulder=at(s*.12,6.53,1.6), bend=at(s*.376,6.76,1.44);
    const tip=at(s*.635,6.13,1.07), root=at(s*.09,6.17,1.38);
    g.quad(shoulder,bend,tip,root,STONE);
    if (light) continue;
    g.rod(at(s*.064,6.21,1.59),at(s*.102,6.11,1.66),.044,.028,CUT,8,false);
    // Raised shoulders with a fan of longer primaries falling behind.
    g.rod(shoulder,bend,.085,.04,LIP,10);
    g.oval(bend,[.042,.042,.042],LIP,8,4);
    const S=new Vector3(...shoulder);
    const face=new Vector3(...bend).sub(S).cross(new Vector3(...tip).sub(S)).normalize();
    if (face.dot(out)<0) face.negate();
    const lift=(p,k)=>p.map((v,i)=>v+face.getComponent(i)*k);
    for (let i=0;i<7;i++) {
      const t=i/6;
      feather(g,lift(at(s*(.135+t*.24),6.49+.227*t,1.546-.095*t),.012),
        lift(at(s*(.21+.429*t),6.07+.087*t,1.30-.217*t),.012),face,.062,.02,i%2?STONE:LIP);
    }
    for (let i=0;i<6;i++) {
      const t=(i+.5)/6;
      const from=[s*(.13+t*.24),6.5+.227*t,1.55-.095*t];
      const to=[s*(.21+.429*t),6.07+.087*t,1.30-.217*t];
      feather(g,lift(at(...from),.034),lift(at(...from.map((v,k)=>v+(to[k]-v)*.46)),.04),
        face,.05,.018,i%2?LIP:STONE);
    }
  }
}

// Swags beneath the tablet and between the eagles. Both levels have
// clustered leaves around a narrower supporting strand in Jackson's view.
function swag(g,light,at,from,to,sag) {
  const n=light?4:10;
  let last;
  for (let j=0;j<=n;j++) {
    const t=j/n, u=4*t*(1-t);
    const [x,y,z]=from.map((v,i)=>v+(to[i]-v)*t);
    const v=y-sag*u, w=z+.44*sag*u, knot=at(x,v,w);
    if (j) g.rod(last,knot,.059,.059,STONE,light?4:8,false);
    last=knot;
    if (light || !j || j===n) continue;
    // T-4576: round clusters and leaves, where they were five-sided beads.
    const dir=j%2?1:-1;
    g.oval(at(x,v,w+.053),[.116,.112,.094],j%2?CUT:STONE,10,5);
    g.oval(at(x+.041*dir,v-.035,w+.114),[.056,.076,.06],LIP,8,4);
  }
}

// Turn the diagonal buttress through a deep S. Parallel rolls follow the
// outer edge and each volute has a continuous spiral on both exposed ends.
function bolsterBlocks(g,a) {
  const p=frame(a);
  g.box(p(0,2.05,2.13),[1.18,.52,1.40],STONE,a);
  g.box(p(0,2.245,2.13),[1.24,.085,1.47],LIP,a);
  g.box(p(0,2.534,2.01),[.815,.53,.82],STONE,a);
}
function bolster(g,light,a) {
  const p=frame(a), w=.411;
  const lower=[2.79,2.568,.491], upper=[4.36,2.31,.22];
  const edge=[[2.79,3.059],[2.99,3.032],[3.18,2.946],[3.41,2.746],
    [3.66,2.516],[3.87,2.396],[4.04,2.36],[4.21,2.41]];
  for (let j=1;j<edge.length;j++) {
    const [y,z]=edge[j-1], [h,d]=edge[j];
    g.quad(p(-w,y,z),p(w,y,z),p(w,h,d),p(-w,h,d),STONE);
    for (const s of signs) {
      g.quad(p(w*s,y,z),p(w*s,y,1.68),p(w*s,h,1.68),p(w*s,h,d),STONE);
      if (light) continue;
      for (const x of [.135,.368]) {
        g.rod(p(x*s,y,z),p(x*s,h,d),.036,.036,LIP,5,false);
      }
      g.rod(p(w*s,y,z-.128),p(w*s,h,d-.128),.031,.031,LIP,5,false);
    }
  }
  for (const [y,z,r] of [lower,upper]) {
    const width=w+.027;
    g.rod(p(-width,y,z),p(width,y,z),r,r,STONE,light?9:18);
    if (light) continue;
    for (const s of signs) {
      for (const x of [.135,.368]) {
        g.rod(p((x-.024)*s,y,z),p((x+.024)*s,y,z),r+.024,r+.024,LIP,14);
      }
      let last;
      for (let j=0;j<=32;j++) {
        const theta=j*.418, radius=r*(.923-.027*j);
        const end=p(s*width,y+radius*sin(theta),z+radius*cos(theta));
        if (j) g.rod(last,end,r*.053,r*.053,CUT,4,false);
        last=end;
      }
    }
  }
}

function podium(g,light,carve) {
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
    carve.push(()=>lion(g,light,yaw+PI/4));
    // Curving lip, six short capped guards and a single dark rail.
    const p=face(0,0,4.37), n=light?12:24;
    const lip=light ? [[.56,1.36],[.76,1.36],[.76,1.25],[.63,1.19]]
      : [[.56,1.36],[.7,1.36],[.744,1.388],[.76,1.344],[.76,1.25],[.63,1.19]];
    g.lathe(p,lip,CUT,n);
    g.lathe(p,[[.63,1.19],[.63,0]],'#3a5655',n);
    let previous;
    for (let i=0;i<6;i++) {
      const angle=(i-2.5)*.54;
      const x=1.48*sin(angle), z=4.37+1.48*cos(angle);
      g.lathe(face(x,0,z),[[.57,.102],[.944,.102],[.987,.119],[1.036,.085],
        [1.055,0]],LIP,light?5:12);
      const guard=face(x,.91,z);
      if (previous) g.rod(previous,guard,.021,.021,SHADE,light?4:6,false);
      previous=guard;
    }
  }
}

/**
 * The drawing above was proportioned to the 60 feet printed in Flinn's guide. Official Views plates
 * 19, 20 and 24 show the shaft higher than the columns with ships' prows before it and more than twice
 * the height of the Colonnade behind: about 50 m from the water through the camera fitted to plate 24.
 * The whole is enlarged by `scale` and the shaft lengthened to `tip`. Its steps could be a fifth wider
 * still; they are held inside the surveyed head of the canal.
 */
export const OBELISK=Object.freeze({ scale:1.82, tall:2.05, tip:50 });

export function drawLionFountain(g,light) {
  // T-4576: the lions, eagles, festoons and scrolls are drawn last, so the
  // mesh can mark them carved (g.carvedFrom, as Columbia's barge, T-4570):
  // they take a faint grain and no masonry courses; the podium, pier and
  // obelisk keep their stone.
  const carve=[];
  podium(g,light,carve);
  for (const [lo,hi,w,tint] of [
    [1.77,2.07,3.53,CUT],[2.07,2.21,3.37,LIP],[2.21,4.91,3.1,STONE],
    [4.91,5.03,3.26,CUT],[5.03,5.13,3.58,LIP]
  ]) g.box([0,(lo+hi)/2,0],[w,hi-lo,w],tint);
  const tip=OBELISK.tip/OBELISK.tall, neck=47/OBELISK.tall;
  // The return under the eagles sweeps down into the projecting
  // cornice. Its ledges cast a narrow dark line above the tablet.
  const cap=[[5.13,1.79],[5.19,1.73],[5.25,1.831],[5.30,1.831],
    [5.39,1.693],[5.58,1.516],[5.63,1.516]];
  for (let i=0;i<4;i++) {
    const a=i*PI/2, p=frame(a);
    for (let j=1;j<cap.length;j++) {
      const [lo,r]=cap[j-1], [hi,t]=cap[j];
      g.quad(p(-r,lo,r),p(r,lo,r),p(t,hi,t),p(-t,hi,t),j===2?CUT:STONE);
    }
    g.quad(p(-1.516,5.63,1.516),p(1.516,5.63,1.516),p(1.09,5.63,1.09),p(-1.09,5.63,1.09),LIP);
    // Taper the shaft to a short pyramid below the round finial.
    g.quad(p(-1.09,5.63,1.09),p(1.09,5.63,1.09),p(.7,neck,.7),p(-.7,neck,.7),STONE);
    g.tri(p(-.7,neck,.7),p(.7,neck,.7),[0,neck+.62,0],LIP);
    carve.push(()=>eagle(g,light,a+PI/4));
    // Recessed inscription panel. The surviving views distinguish the frame.
    g.box(p(0,3.57,1.578),[1.93,2.38,.075],DARK,a);
    g.box(p(0,3.57,1.64),[1.884,2.334,.075],STONE,a);
    for (const s of signs) {
      g.box(p(s*.867,3.57,1.68),[.054,2.18,.058],LIP,a);
      g.box(p(0,3.57+s*1.117,1.68),[1.788,.054,.058],LIP,a);
    }
    bolsterBlocks(g,a+PI/4);
    carve.push(()=>bolster(g,light,a+PI/4));
    carve.push(()=>{
      for (const s of signs) {
        // From the central knot to the exposed eye of each lower scroll.
        swag(g,light,p,[0,2.43,1.691],[s*1.49,2.79,2.125],.55);
      }
      swag(g,light,p,[-1.05,5.89,1.292],[1.05,5.89,1.292],.229);
    });
    if (light) continue;
    // Jackson looks north from the Colonnade. Only the facing tablet is
    // legible. Preserve the historical wording and the split words.
    if (i===2) {
      const face=(tint,...points)=>g.quad(...points.map(v=>p(...v)),tint);
      const lines=['FOUR HUNDRED YEARS','AFTER THE DISCOVERY','OF THIS CONTINENT BY',
        'CHRISTOPHER COLUMBUS','THE NATIONS OF THE WORLD','UNITE ON THIS SPOT TO',
        'COMPARE IN FRIENDLY EMU','LATION THEIR ACHIEVEMENTS','IN ART SCIENCE MANUFAC',
        'TURES AND AGRICULTURE'];
      lines.forEach((text,j)=>lettering(face,text,0,4.32-.175*j,1.686,j===0?1.45:1.616,.126,DARK));
    }
  }
  g.lathe([0,0,0],[[neck+.5,.11],[neck+.72,.24],[neck+.82,.12],[tip,0]],DARK,light?10:16);
  g.carvedFrom=g.count();
  for (const draw of carve) draw();
}
