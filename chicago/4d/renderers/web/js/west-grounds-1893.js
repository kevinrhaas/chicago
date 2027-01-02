// SPDX-License-Identifier: GPL-3.0-or-later
// Two off-site groups, each fitted to the 1893 Raymond & Whitcomb street
// grid. See WEST-GROUNDS.md for dated evidence and registration limits.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { FOSTER, WOMENS_HALLS, fosterHall } from './campus-women-1893.js';
import { PEN, YARD, penRails } from './wild-west-props-1893.js';

const stone='#a99d87', trim='#dfd4bb', slate='#625e55', recess='#443e39', glass='#33444a';
const wood='#815a39', fascia='#b89664', felt='#6c6354', canvas='#e3d3b5';
const foot=.3048;

// The first campus frontage runs south from 58th, facing east. +Z is south.
// Lengths in feet, with the dormitory total split in proportion to capacity.
const range=[
  ['cobb_lecture','Cobb Lecture Hall',160,80,4,5],
  ['graduate','Graduate Hall',67.5,60,4,4],
  ['middle_divinity','Middle Divinity Hall',135,60,5,3],
  ['south_divinity','South Divinity Hall',67.5,60,4,4],
];

function campus(g,walk,length,width,levels,bays,cobb,light) {
  const a=width/2, b=length/2, tall=cobb||levels===5;
  const h=cobb?18.6:levels===5?17.5:13.4, peak=h+(cobb?7.8:5.7);
  const box=(x,y,z,w,d,l,c)=>g.box([x,y,z],[w,d,l],c);
  box(0,h/2,0,width,h,length,stone);
  box(0,.48,0,width+.39,1.27,length,slate);
  for(const y of [1.19,h-.28]) box(0,y,0,width+.43,.3,length,trim);
  for(const s of [-1,1]) {
    const x=s*a;
    g.quad([x,h,-b],[0,peak,-b],[0,peak,b],[x,h,b],slate);
    g.tri([-a,h,s*b],[a,h,s*b],[0,peak,s*b],stone);
    if(!light) for(let i=-1;i<=1;i++) {
      for(let j=0;j<levels;j++) box(i*2.15,(j+.56)*h/levels,s*b,1.18,1.84,.13,glass);
    }
  }
  const pitch=length/bays;
  function pair(x,z,y,s) {
    box(x,y,z,.14,2.18,2.43,recess);
    box(x+s*.08,y,z,.1,1.9,2.17,glass);
    box(x+s*.16,y,z,.11,2.16,.12,trim);
    if(!light) {
      box(x+s*.16,y+.35,z,.1,.1,2.24,trim);
      box(x+s*.17,y-1.14,z,.31,.17,2.64,trim);
    }
  }
  for(let i=0;i<bays;i++) {
    const z=-b+(i+.5)*pitch, central=tall&&i===Math.floor(bays/2);
    const half=pitch*.45, face=a+(central?1.76:.69);
    const cap=h+(central?1.3:0), tip=cap+half*1.05;
    const n=central?3:tall?2:1;
    box((face+a)/2,cap/2,z,face-a,cap,2*half,stone);
    g.tri([face,cap,z-half],[face,tip,z],[face,cap,z+half],stone);
    for(const s of [-1,1]) {
      const edge=z+s*half;
      g.quad([face,cap,edge],[face,tip,z],[0,tip,z],[0,cap,edge],slate);
      if(central)box((face+a)/2,h+.65,edge,face-a,1.3,.17,stone);
      g.rod([face+.07,cap,edge],[face+.07,tip,z],.15,.15,trim,5);
      box(face,cap/2,edge,.35,cap,.31,trim);
    }
    box(face,cap-.25,z,.4,.29,half*2,trim);
    if(cobb) {
      // Paired stone pinnacles and the tall tracery window in the
      // projection shown in the plate opposite Goodspeed p. 222.
      const r=central?.77:.41;
      for(const s of [-1,1]) {
        const edge=z+s*(half-.11), x=face-.17;
        const mast=(a,b,r0,r1,c)=>g.rod([x,a,edge],[x,b,edge],r0,r1,c,8);
        mast(cap-4,cap+1.54,r,r,stone);
        mast(cap-.35,cap-.11,r+.12,r+.12,trim);
        for(let j=0;j<3;j++)box(x+r,cap+.62,edge+(j-1)*r*.55,.1,1.22,r*.29,recess);
        mast(cap+1.52,cap+1.73,r+.09,r+.09,trim);
        mast(cap+1.73,cap+(central?4.7:3.45),r+.06,.04,trim);
      }
      if(central) {
        const x=face+.18, y=cap-4.65;
        box(face+.1,y-2.56,z,.16,5.12,4.32,glass);
        g.tri([x,y,z-2.16],[x,y+3.23,z],[x,y,z+2.16],glass);
        box(x,y-5.26,z,.48,.32,5.1,trim);
        for(const s of [-1,1]) {
          const edge=z+s*2.16;
          box(x,y-2.56,edge,.21,5.12,.26,trim);
          g.rod([x,y,edge],[x,y+3.23,z],.17,.17,trim,6);
        }
        for(let j=-2;j<=2;j++) {
          const rise=3.23-Math.abs(j)*1.07;
          box(x,y+(rise-5.12)/2,z+j*.72,.13,rise+5.12,.11,trim);
        }
      }
    }
    if(tall) {
      box(face+.12,tip+.34,z,.16,.95,.17,trim);
      box(face+.12,tip+.55,z,.19,.19,.65,trim);
    }
    for(let j=0;j<levels;j++) {
      const y=(j+.56)*h/levels;
      pair(-a,z,y,-1);
      if(cobb&&central&&j>=2)continue;
      for(let k=0;k<n;k++) {
        const dz=(k-(n-1)/2)*2.88;
        if(central && j===0 && k===1) {
          for(const s of [-1,1]) {
            box(face+.16,1.62,z+s*1.35,.42,3.25,.26,trim);
            g.rod([face+.15,3.24,z+s*1.35],[face+.15,4.21,z],.16,.16,trim,6);
          }
          box(face,1.62,z,.21,3.24,2.53,recess);
          for(const s of [-1,1])box(face+.11,1.37,z+s*.55,.11,2.74,1.04,wood);
          g.tri([face+.09,3.24,z-1.25],[face+.09,4.06,z],[face+.09,3.24,z+1.25],glass);
        } else pair(face,z+dz,y,1);
      }
    }
    for(let j=tall?-1:0;j<=(tall?1:0);j++)
      box(face,cap+half*.35,z+j*.95,.16,Math.min(half*.5,1.9),.78,glass);
    if(central) {
      // One eastward board walk for each main entrance.
      const length=14-1.14;
      const count=light?1:42;
      for(let j=0;j<count;j++) {
        const a=face+j*length/count, b=a+length/count;
        walk.quad([a,.05,z-1.14],[a,.05,z+1.14],[b,.05,z+1.14],[b,.05,z-1.14],j%2?fascia:'#b08d5e');
      }
    }
    if(central) for(const s of [-1,1]) {
      box(0,peak-1,z+s*half,1.29,6,.88,stone);
      box(0,peak+2,z+s*half,1.55,.36,1.09,trim);
    }
  }
}

// Horse-shoe plan opens to the north. Each pair gives the inner and
// outer ends of a radial bent, shared by adjoining bays of timber seating.
export const STAND={radius:82,depth:17,steps:18,rise:6.32,first:.55};
export function wildWestBents() {
  const out=[], {radius}=STAND;
  const bent=(x,z,dx,dz)=>out.push({x,z,dx,dz});
  for(let i=10;i>0;i--) bent(-radius,-9*i,-1,0);
  for(let i=0;i<=30;i++) {
    const t=i*Math.PI/30, x=-Math.cos(t), z=Math.sin(t);
    bent(radius*x,radius*z,x,z);
  }
  for(let i=1;i<=10;i++) bent(radius,-9*i,1,0);
  return out;
}
/** T-4431: where the Wild West's grandstand stands (its frame: x east, z south, y up from the ground at
 *  its origin), and its seats: on each tread of each bay, a place every 0.5 m along the row, facing the
 *  arena. { x, y, z, yaw } in that frame, yaw turning the sitter's +z to face the arena's middle. */
export const WILD_WEST_ORIGIN=Object.freeze({e:4049,n:-11683});
export function wildWestSeats() {
  const list=wildWestBents(), out=[], {depth,steps,rise,first}=STAND;
  for(let i=1;i<list.length;i++) {
    const a=list[i-1], b=list[i];
    for(let j=1;j<steps;j++) {
      const r=(j+.62)*depth/steps, y=first+rise*j/steps;
      const ax=a.x+r*a.dx, az=a.z+r*a.dz, bx=b.x+r*b.dx, bz=b.z+r*b.dz;
      const len=Math.hypot(bx-ax,bz-az), n=Math.max(1,Math.floor(len/.5));
      // facing in: against the bay's outward direction
      const dx=(a.dx+b.dx)/2, dz=(a.dz+b.dz)/2, yaw=Math.atan2(-dx,-dz);
      for(let k=0;k<n;k++) {
        const t=(k+.5)/n;
        out.push({x:ax+(bx-ax)*t,y,z:az+(bz-az)*t,yaw,bay:i,row:j});
      }
    }
  }
  return out;
}
// T-4633: the Lakota performers' lodges. The 1893 advertisement's plan marks "Camp" round
// the arena; the show's photographs (one of the owner's, undated, and the arena photograph
// in the McCracken library) show canvas tipis: a cone of canvas over a tripod of poles that
// cross and stand out above it, two smoke flaps held open by outer poles, a low door
// toward the arena, the seam pinned above it, the top darkened by smoke. Some were painted;
// which, and with what, is ours (L-1893-wild-west-lakota-4633).
const TIPI={base:2.75,cross:5,poles:1.5};
const PAINTS=[null,['#8c3a2c','#2f3f5e'],null,['#33415c','#9b4037'],null,null,['#9b4037','#c9a23f'],null];
function tipi(g,x,z,side,k,light) {
  const {base,cross,poles}=TIPI, sides=light?8:12;
  const r=y=>base*(1-y/(cross+.42));
  const paint=PAINTS[k%PAINTS.length], smoke='#8f8068';
  const cone=(y0,y1,c)=>g.rod([x,y0,z],[x,y1,z],r(y0),r(y1),c,sides,false);
  cone(-.16,paint?.62:.3,paint?paint[0]:'#cdbb98');
  cone(paint?.62:.3,4,canvas);
  cone(4,cross,smoke);
  // On the cone's own surface at a bearing (0 toward the arena) and a height, a little proud.
  const on=(a,y,out=.03)=>[x-side*(r(y)+out)*Math.cos(a),y,z+(r(y)+out)*Math.sin(a)];
  // The poles, crossed where the canvas ends and fanned above it.
  const n=light?5:11;
  for(let i=0;i<n;i++) {
    const a=i*2*Math.PI/n+k, lean=.75+.3*Math.sin(i*2.4+k);
    g.rod([x-.1*Math.cos(a),cross-.5,z-.1*Math.sin(a)],[x+lean*Math.cos(a),cross+poles*(.75+.25*Math.cos(i*1.7)),z+lean*Math.sin(a)],.045,.022,wood,4,false);
  }
  // The door, the pinned seam above it, and the two smoke flaps on their poles.
  // (its foot stands off the canvas far enough to clear the cone's flat sides)
  g.tri(on(-.22,0,.14),on(.22,0,.14),on(0,1.55,.06),recess);
  if(!light)for(let y=1.9;y<3.9;y+=.33)g.rod(on(-.035,y,.05),on(.035,y,.05),.012,.012,wood,3,false);
  for(const s of [-1,1]) {
    const tip=on(s*.62,cross-.15,.95);
    g.quad(on(0,3.95),on(s*.3,3.95,.25),tip,on(0,cross-.05),s>0?'#d8c7a6':canvas);
    if(!light)g.rod(on(s*2.6,0,.5),tip,.03,.022,wood,3,false);
  }
  // Painted lodges: a coloured ground at the foot and discs round the canvas.
  if(paint&&!light)for(let i=0;i<6;i++) {
    const a=i*Math.PI/3+.52, y=2.15, c=on(a,y,.045), rim=[];
    for(let q=0;q<12;q++)rim.push(on(a+.19*Math.cos(q*Math.PI/6)*2.75/r(y)*.5,y+.34*Math.sin(q*Math.PI/6),.04));
    for(let q=0;q<12;q++)g.tri(c,rim[q],rim[(q+1)%12],paint[i%2]);
  }
}
function grounds(g,earth,camp,light,block) {
  const edge=[], {radius,depth}=STAND;
  for(const {x,z,dx,dz} of wildWestBents()) edge.push((r,y)=>[x+r*dx,y,z+r*dz]);
  const beam=(p,q,r=.14)=>g.rod(p,q,r,r,wood,4,false);
  for(const [i,a] of edge.entries()) {
    for(const r of [0,depth])beam(a(r,-.23),a(r,r?11:8.5),.21);
    beam(a(0,8.5),a(depth,11));
    if(!light)beam(a(0,6),a(4,9));
    if(!i)continue;
    const b=edge[i-1];
    block([a(0),b(0),b(depth),a(depth)],i%5?11.4:14.5);
    g.quad(a(-.6,8.46),b(-.6,8.46),b(depth+.34,11.14),a(depth+.34,11.14),felt);
    g.quad(a(-.6,8.46),a(-.6,7.92),b(-.6,7.92),b(-.6,8.46),fascia);
    g.quad(a(depth,0),a(depth,8.7),b(depth,8.7),b(depth,0),wood);
    beam(a(depth,10.85),b(depth,10.85));
    if(!light) {
      beam(a(depth,.17),b(depth,8.64));
      beam(a(depth,8.64),b(depth,.17));
    }
    // Leave the first 1.45 m of each bay open for the stair.
    const p=b(0,1.1), q=a(0,1.1);
    beam(q,p.map((v,k)=>v+(q[k]-v)*1.45/Math.hypot(q[0]-p[0],q[2]-p[2])),.084);
    const steps=STAND.steps;
    for(let j=0;j<steps;j++) {
      const r=j*depth/steps, next=(j+1)*depth/steps;
      const y=.55+6.32*j/steps;
      g.quad(a(r,y),b(r,y),b(next,y),a(next,y),i%6?fascia:wood);
      g.quad(a(r,y),a(r,y-6.32/steps),b(r,y-6.32/steps),b(r,y),wood);
    }
    // T-4633: arc lamps hung before the stand for the evening show, as the photograph
    // of the Lakota performers before it shows them.
    if(i%4===2) {
      beam(a(-.75,-.2),a(-.75,7.4),.07);
      beam(a(-.75,7.4),a(-1.75,7.4),.03);
      g.oval(a(-1.75,6.98),[.2,.3,.2],'#ece6d4',light?5:8,light?3:4);
      if(!light)g.rod(a(-1.75,7.38),a(-1.75,7.22),.07,.12,'#3c3a36',6);
    }
    if(i%5===0) {
      beam(a(depth,11),a(depth,14.42),.064);
      g.tri(a(depth,14.42),a(depth,13.16),a(depth+3.83,13.32),i%10?'#9b4037':canvas);
    }
    if(i===1||i===edge.length-1) {
      const end=i===1?b:a;
      g.quad(end(0,0),end(depth,0),end(depth,6.85),end(0,.55),wood);
    }
  }
  // Arena earth grade and the adjoining canvas camp. Leave the northern
  // approach clear of both tents and collision polygons.
  for(let i=1;i<edge.length;i++)earth.tri([0,.038,0],edge[i-1](0,.038),edge[i](0,.038),'#c6a373');
  earth.tri([0,.038,0],edge.at(-1)(0,.038),edge[0](0,.038),'#c6a373');
  for(const side of [-1,1]) for(let j=0;j<12;j++) {
    const x=side*(111+(j%2)*6), z=-74+j*14;
    const tint=j%3?canvas:'#c8bda3';
    // The camp is canvas: its own piece, so it wears cloth and not the stand's boards.
    if(j%3) {
      tipi(camp,x,z,side,j+(side>0?12:0),light);
    } else {
      camp.box([x,1,z],[7,2.2,10],tint);
      for(const s of [-1,1]) {
        camp.quad([x,4.6,z-5],[x,4.6,z+5],[x+s*3.59,2.1,z+5],[x+s*3.59,2.1,z-5],canvas);
        camp.tri([x,4.6,z+s*5],[x-3.5,2.1,z+s*5],[x+3.5,2.1,z+s*5],tint);
      }
      camp.box([x-side*3.51,1,z],[.05,2,1.8],recess);
    }
    const d=j%3?3.45:5;
    block([[x-3.5,0,z-d],[x+3.5,0,z-d],[x+3.5,0,z+d],[x-3.5,0,z+d]],j%3?6:4.6);
  }
  backdrop(g,light,block);
  deadwoodCoach(g,light,block,24,-66);
  // T-4633: the buffalo pen (bison-1893.js keeps the herd): posts and three rails of rough
  // timber. The programme's item 17 is the buffalo hunt; where the herd was kept between
  // shows, and the pen's size, are ours (L-1893-wild-west-company-4633).
  for(const [from,to,r] of penRails()) g.rod(from,to,r,r*.9,'#6b5a45',light?4:5,false);
  const t=.2;
  for(const [ax,az,bx,bz] of [[PEN.x0,PEN.z0,PEN.x1,PEN.z0],[PEN.x1,PEN.z0,PEN.x1,PEN.z1],[PEN.x0,PEN.z1,PEN.x1,PEN.z1],[PEN.x0,PEN.z0,PEN.x0,PEN.z1]]) {
    block([[ax-t,0,az-t],[bx+t,0,az-t],[bx+t,0,bz+t],[ax-t,0,bz+t]],1.75);
  }
  // The yard behind the scenery's east wing, where the six buffalo of the hunt wait and come
  // back to: fenced on three sides, open at the west toward the scenery's opening. Its place
  // and size are ours (L-1893-wild-west-hunt-4633).
  for(const [from,to,r] of penRails(YARD,true)) g.rod(from,to,r,r*.9,'#6b5a45',light?4:5,false);
  for(const [ax,az,bx,bz] of [[YARD.x0,YARD.z0,YARD.x1,YARD.z0],[YARD.x1,YARD.z0,YARD.x1,YARD.z1],[YARD.x0,YARD.z1,YARD.x1,YARD.z1]]) {
    block([[ax-t,0,az-t],[bx+t,0,az-t],[bx+t,0,bz+t],[ax-t,0,bz+t]],1.75);
  }
}

// T-4427: the painted canvas mountains that closed the arena's open end, the
// show's scenery (Tribune, May 1893). Two wings on timber frames leave the
// north approach open between them. The painting faces the stands (+z).
const BACKDROP={z:-92,inner:10,outer:80,height:9.2};
function backdrop(g,light,block) {
  const {z,inner,outer,height}=BACKDROP, frame='#6d5035';
  const sky='#a9bccb', haze='#c9d2d2', rock='#7b7688', shade='#625f73', snow='#eeeeea', hill='#6f7247', plain='#a58a5a';
  for(const side of [-1,1]) {
    const x0=side<0?-outer:inner, x1=side<0?-inner:outer;
    // The canvas: sky above haze, painted side to the south; plain canvas behind.
    g.quad([x0,.6,z],[x1,.6,z],[x1,height*.55,z],[x0,height*.55,z],haze);
    g.quad([x0,height*.55,z],[x1,height*.55,z],[x1,height,z],[x0,height,z],sky);
    g.quad([x1,.6,z-.03],[x0,.6,z-.03],[x0,height,z-.03],[x1,height,z-.03],canvas);
    g.box([(x0+x1)/2,.3,z],[x1-x0,.6,.12],frame);
    // Ranges of peaks, a far violet line and a nearer grey one, snow on the tallest.
    const peaks=light?7:14;
    for(const [k,tint,lo,hi,dz] of [[0,shade,5.4,8.6,.03],[1,rock,3.8,7.2,.05]]) {
      let prev=[x0,2.4];
      for(let i=1;i<=peaks;i++) {
        const t=i/peaks, x=x0+(x1-x0)*t-(i<peaks?(x1-x0)/peaks*.5:0);
        const y=i<peaks?lo+(hi-lo)*(.5+.5*Math.sin(i*2.3+k*1.7+side)):2.4;
        const mid=[(prev[0]+x)/2,(prev[1]+y)/2-.9*(1-k*.3)];
        for(const [a,b] of [[prev,mid],[mid,[x,y]]]) g.quad([a[0],2.4,z+dz],[b[0],2.4,z+dz],[b[0],b[1],z+dz],[a[0],a[1],z+dz],tint);
        if(y>7&&!light) g.tri([x-.9,y-1.1,z+dz+.01],[x+.9,y-1.1,z+dz+.01],[x,y,z+dz+.01],snow);
        prev=[x,y];
      }
    }
    // Foothills and the plain painted down to the arena floor.
    const rolls=light?4:9;
    for(let i=0;i<rolls;i++) {
      const a=x0+(x1-x0)*i/rolls, b=x0+(x1-x0)*(i+1)/rolls;
      const ya=2.6+.9*Math.sin(i*1.9+side), yb=2.6+.9*Math.sin((i+1)*1.9+side);
      g.quad([a,.6,z+.07],[b,.6,z+.07],[b,yb,z+.07],[a,ya,z+.07],i%2?hill:'#66683f');
    }
    g.quad([x0,.6,z+.09],[x1,.6,z+.09],[x1,1.3,z+.09],[x0,1.3,z+.09],plain);
    // The frame behind: posts every seven metres, raking struts to the ground.
    for(let x=x0;x<=x1+.01;x+=(x1-x0)/10) {
      g.rod([x,0,z-.12],[x,height+.2,z-.12],.11,.11,frame,4,false);
      if(!light)g.rod([x,height*.7,z-.12],[x,0,z-5],.07,.07,frame,4,false);
    }
    block([[x0,0,z-.3],[x1,0,z-.3],[x1,0,z+.3],[x0,0,z+.3]],height);
  }
}

// The Deadwood mail coach the show's Indians attacked in the arena: a Concord
// coach on leather thoroughbraces, standing ready by the scenery between acts.
function deadwoodCoach(g,light,block,cx,cz) {
  const body='#6b2f25', gear='#c49a3a', leather='#3b2a20', dark='#2a2522';
  g.box([cx,1.75,cz],[1.5,1.35,2.5],body);
  g.oval([cx,1.15,cz],[.75,.25,1.3],body,light?8:12,3);
  for(const s of [-1,1]) {
    g.box([cx+s*.76,2.05,cz],[.04,.55,1.6],dark);
    g.rod([cx+s*.55,1.1,cz-1.4],[cx+s*.55,1.1,cz+1.4],.04,.04,leather,4,false);
    // Wheels: the rear ones larger, yellow running gear, spokes on the near faces.
    for(const [wz,r] of [[cz+1.15,.78],[cz-1.2,.62]]) {
      g.rod([cx+s*.95,r,wz],[cx+s*1.03,r,wz],r,r,gear,light?10:16,true);
      g.rod([cx+s*.9,r,wz],[cx+s*1.08,r,wz],.12,.12,dark,8,true);
      if(!light) for(let k=0;k<6;k++) {
        const t=k*Math.PI/6;
        g.rod([cx+s*1.04,r+Math.cos(t)*r*.92,wz+Math.sin(t)*r*.92],[cx+s*1.04,r-Math.cos(t)*r*.92,wz-Math.sin(t)*r*.92],.025,.025,leather,4,false);
      }
    }
  }
  g.rod([cx-.95,.62,cz-1.2],[cx+.95,.62,cz-1.2],.05,.05,gear,6);
  g.rod([cx-.95,.78,cz+1.15],[cx+.95,.78,cz+1.15],.05,.05,gear,6);
  g.box([cx,2.25,cz-1.55],[1.3,.25,.6],leather);
  g.box([cx,2.65,cz-1.35],[1.3,.55,.12],leather);
  g.box([cx,1.6,cz+1.6],[1.2,.8,.7],leather);
  g.box([cx,2.5,cz],[1.45,.08,2.3],dark);
  for(const s of [-1,1]) g.rod([cx+s*.7,2.62,cz-1.1],[cx+s*.7,2.62,cz+1.1],.025,.025,gear,4,false);
  g.rod([cx,.65,cz-1.5],[cx,.75,cz-4.2],.05,.04,gear,6);
  block([[cx-1.1,0,cz-4.2],[cx+1.1,0,cz-4.2],[cx+1.1,0,cz+2],[cx-1.1,0,cz+2]],2.8);
}

export function addWestGrounds(pieces,footprints,ground,material,light) {
  function add(g,owner,x,n) {
    const mesh=new THREE.Mesh(g.geometry(),material);
    mesh.name='context:fair:'+owner.id;
    mesh.position.set(x,ground(x,n),-n);
    mesh.castShadow=!light;
    mesh.receiveShadow=true;
    pieces.push({mesh,owner});
    return mesh;
  }
  // Give the board walks and arena the same depth bias as street ribbons.
  const paving=material.clone();
  paving.onBeforeCompile=material.onBeforeCompile;
  paving.customProgramCacheKey=material.customProgramCacheKey;
  paving.polygonOffset=true;
  paving.polygonOffsetFactor=-1;
  paving.polygonOffsetUnits=-2;
  function pave(g,owner,e,n) {
    const surface=add(g,owner,e,n);
    surface.name+=':grade';
    surface.material=paving;
    surface.castShadow=false;
  }
  let north=-10829;
  for(const [name,label,feet,across,levels,bays] of range) {
    const g=sculpture(), length=feet*foot, width=across*foot;
    const e=3010-width/2, n=north-length/2;
    const walk=sculpture();
    campus(g,walk,length,width,levels,bays,name==='cobb_lecture',light);
    if(name==='cobb_lecture') {
      // Connect the two entrance spurs to the north edge of 59th Street.
      const lane=3025.76-e, end=11009.28+n;
      const count=light?1:Math.ceil((end+1.14)/.45);
      for(let j=0;j<count;j++) {
        const a=-1.14+j*(end+1.14)/count, b=a+(end+1.14)/count;
        walk.quad([lane-1.14,.05,a],[lane-1.14,.05,b],[lane+1.14,.05,b],[lane+1.14,.05,a],j%2?fascia:'#b08d5e');
      }
      // Young trees in the open ground east of the Ellis frontage.
      for(let j=0;j<15;j++) {
        const x=lane+7+1.3*Math.cos(j*3), z=8+j*9.85;
        const y=4.75+1.3*Math.sin(j*2);
        g.rod([x,-.16,z],[x,y,z],.17,.1,wood,6);
        for(let k=0;k<(light?1:3);k++) {
          const c=k===0?'#557643':k===1?'#678349':'#4f673a';
          g.oval([x+(k===0?0:k===1?1.1:-1.1),y+.69-k*.45,z+Math.sin(k)],
            [1.94,2.76,2.02],c,7,4);
        }
      }
    }
    const owner={id:name+'_hall_1893',label:'University of Chicago · '+label,
      source_ids:['goodspeed_university_1916','raymond_whitcomb_jackson_park_1893'],
      confidence:'reconstructed',
      note:'Part of the 430-foot Ellis Avenue range occupied in 1892. The gables follow the 1893 Ferris Wheel view. Setback, internal divisions, heights and stone colours are estimates.'};
    const mesh=add(g,owner,e,n);
    if(levels===5||name==='cobb_lecture')pave(walk,owner,e,n);
    mesh.geometry.computeBoundingBox();
    footprints.push({id:owner.id,pts:[[3010-width,north],[3012,north],[3012,north-length],[3010-width,north-length]],
      top:mesh.position.y+mesh.geometry.boundingBox.max.y});
    north-=length;
  }
  // The women's halls at the campus's south-east corner; see campus-women-1893.js.
  const women=(id,label,e,n,w,d,draw,note)=>{
    const g=sculpture();
    draw(g);
    const owner={id:id+'_hall_1893',label:'University of Chicago · '+label,
      source_ids:['goodspeed_university_1916','raymond_whitcomb_jackson_park_1893'],confidence:'reconstructed',note};
    const mesh=add(g,owner,e,n);
    mesh.geometry.computeBoundingBox();
    footprints.push({id:owner.id,pts:[[e-w/2,n+d/2],[e+w/2,n+d/2],[e+w/2,n-d/2],[e-w/2,n-d/2]],
      top:mesh.position.y+mesh.geometry.boundingBox.max.y});
  };
  women('foster','Foster Hall',FOSTER.e,FOSTER.n,FOSTER.w+.6,FOSTER.d+1,g=>fosterHall(g,light),
    'The south front, its two turrets and its place follow Official Views plate 91. Foster was finished in October 1893. Its walls and roof are shown complete on a summer day, which is inferred. The sides and back are estimates.');
  for(const [id,label,e,n] of WOMENS_HALLS) women(id,label,e,n,14.6,28,
    g=>campus(g,sculpture(),28,13,4,3,false,light),
    'One of two equal four-storey dormitories finished in summer 1893. Its place along the avenue, size and elevations are estimates.');
  const g=sculpture(), {e,n}=WILD_WEST_ORIGIN, y=ground(e,n);
  const owner={id:'wild_west_1893',label:'Buffalo Bill’s Wild West · grandstand and camp',
    source_ids:['tribune_wild_west_1893','wild_west_advertisement_1893','wild_west_indians_chicago_1893_photo','raymond_whitcomb_jackson_park_1893'],confidence:'reconstructed',
    note:'An independent show outside the exposition. The May 8 Tribune describes the wooden pavilion. The show’s 1893 advertisement places the covered grandstand, the arena, the scenery at its open end and the camp between 62nd and 63rd Streets. The Lakota performers’ canvas tipis and the arc lamps before the stand follow photographs of the show. The staging, hours, dimensions, roofing, the number and painting of the lodges and the tent arrangement are estimates.'};
  let i=0;
  const earth=sculpture(), camp=sculpture();
  grounds(g,earth,camp,light,(points,h)=>footprints.push({id:owner.id+':'+(++i),
    pts:points.map(([x,,z])=>[e+x,n-z]),top:y+h}));
  add(g,owner,e,n);
  add(camp,owner,e,n).name+=':camp';
  pave(earth,owner,e,n);
  return range.length+1;
}
