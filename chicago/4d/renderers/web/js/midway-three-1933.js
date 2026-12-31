// T-4423. The rest of the Midway's rides on the April map: the Hey Dey beside
// Bozo and The Barrels behind them (the guide's and The Billboard's Rapids,
// Maynes & Illions), and the empty plot south of the Seminole village, given
// to that show's archery course and high dive (The Billboard, June 3, 1933).
// The map gives the outlines; the Curt Teich aerial card (LoC 2025665694)
// gives the Hey Dey's pale skirt round a dark ring of cars and the Rapids'
// hooped barrel; Maynes's patent (US 1,906,763) gives the barrel's build. The
// rest is reconstructed (L-1933-midway-rides-4423, L-1933-seminole-grounds-4423).
import * as THREE from 'three';
import { meshKit } from './island-south-1933.js';
import { rideBatch, rideCycle } from './midway-service-1933.js';
import { facadeFrame as frame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const tau=Math.PI*2;
const ivory='#f1e4c4', panel='#d9c59b', dark='#3d3833', boards='#7c6450', steel='#7e8f95';
const wine=0x8a2f2a, blue=0x1d5168, canvas=0xe9dfc6, stripe=0xb2402c, hoop=0x7a2e25;

const mean=pts=>pts.reduce(([x,y],[e,n])=>[x+e/pts.length,y+n/pts.length],[0,0]);
function material() {
  return new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72,side:THREE.DoubleSide});
}
// Moving parts: one clock per ride, no stops (nobody boards from the walk).
function service(update) {
  return {stops:[],cars:()=>[],waitFor(){},hold(){},update(dt) {
    if(Number.isFinite(dt) && dt>0) update(Math.min(dt,1));
  }};
}

// The Hey Dey: the outer dashed oval is the skirt; the framed ring inside it
// on the map is the platform the cars run on, round a pale centre.
// T-4593: from the drive it read as a blank wall round a box. The skirt is now
// a panelled ride fence with a rail over it (the make of the fence round Lindy
// Loop in the elevated Midway photograph), opened toward the drive by steps
// under a name board in the guide's spelling; the centre is a low island with
// an eight-sided operator's kiosk under a striped roof; the cars are round
// tubs with high backs. No picture shows this ride from the ground, so all of
// it is reconstructed (L-1933-heydey-front-4593).
export function drawHeydey(record,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api);
  const outer=record.parts[0].pts;
  const c=mean(outer);
  // Axes from the plan: the long axis runs through the farthest point.
  let far=outer[0], fd=0;
  for (const p of outer) { const d=Math.hypot(p[0]-c[0],p[1]-c[1]); if (d>fd) {fd=d; far=p;} }
  const a=fd, u=[(far[0]-c[0])/a,(far[1]-c[1])/a], v=[-u[1],u[0]];
  const b=Math.max(...outer.map(p=>Math.abs((p[0]-c[0])*v[0]+(p[1]-c[1])*v[1])));
  const at=(f,phi)=>[c[0]+a*f*Math.cos(phi)*u[0]+b*f*Math.sin(phi)*v[0], c[1]+a*f*Math.cos(phi)*u[1]+b*f*Math.sin(phi)*v[1]];
  const M=light?28:48, step=tau/M, ground=bottom-datum;
  const skirt=1.35, deck=.95, inner=.77, rail=2.02, isle=1.12;
  const red='#8f2f27', cap='#f3e8cc';
  // The way in faces the drive: the middle of the oval's long east side.
  // The panels are counted from the entrance so it sits square on that axis.
  const east=v[0]>0?Math.PI/2:-Math.PI/2, wide=light?1:2;
  const phase=east-wide*step/2, open=i=>i<wide;
  const g0=phase, g1=phase+wide*step;
  const P=(f,phi,h)=>[...at(f,phi),h];
  for (let i=0;i<M;i++) {
    const t0=phase+i*step, t1=t0+step;
    // The platform between the skirt and the centre, dark boards.
    const edge=open(i)?.9:.97;
    k.quad(P(edge,t0,deck),P(edge,t1,deck),P(inner,t1,deck),P(inner,t0,deck),i%2?boards:'#6b5544');
    if (open(i)) continue;
    // The skirt: pale panels in a frame, a base board and a capping rail.
    k.quad(P(1,t0,ground),P(1,t1,ground),P(1,t1,skirt),P(1,t0,skirt),i%2?ivory:panel);
    k.quad(P(.985,t1,ground),P(.985,t0,ground),P(.985,t0,skirt),P(.985,t1,skirt),dark);
    k.quad(P(1.015,t0,skirt),P(1.015,t1,skirt),P(.97,t1,skirt),P(.97,t0,skirt),cap);
    k.quad(P(1.015,t0,skirt-.08),P(1.015,t1,skirt-.08),P(1.015,t1,skirt),P(1.015,t0,skirt),cap);
    k.quad(P(1.008,t0,ground),P(1.008,t1,ground),P(1.008,t1,.17),P(1.008,t0,.17),red);
    const l=t0+step*.13, r=t1-step*.13;
    k.quad(P(1.004,l,.33),P(1.004,r,.33),P(1.004,r,1.1),P(1.004,l,1.1),i%2?'#e2d2a9':'#ead9b3');
    if (!light) {
      // A red bead round each panel.
      const e=step*.012;
      k.quad(P(1.006,l,.33),P(1.006,r,.33),P(1.006,r,.36),P(1.006,l,.36),red);
      k.quad(P(1.006,l,1.07),P(1.006,r,1.07),P(1.006,r,1.1),P(1.006,l,1.1),red);
      k.quad(P(1.006,l,.33),P(1.006,l+e,.33),P(1.006,l+e,1.1),P(1.006,l,1.1),red);
      k.quad(P(1.006,r-e,.33),P(1.006,r,.33),P(1.006,r,1.1),P(1.006,r-e,1.1),red);
    }
    // A post at each joint and a hand rail over the skirt.
    k.post(at(1.003,t0),.045,ground,rail+.06,red,4);
    k.two(P(1.003,t0,rail-.07),P(1.003,t1,rail-.07),P(1.003,t1,rail),P(1.003,t0,rail),cap);
    if (!light) k.two(P(1.003,t0,1.66),P(1.003,t1,1.66),P(1.003,t1,1.7),P(1.003,t0,1.7),cap);
  }
  // Five steps rise inside the oval from the walk to the platform, between
  // two cheeks; two tall posts carry the name board over them.
  const steps=5, run=.1/steps;
  for (let s=0;s<steps;s++) {
    const f0=1-run*s, f1=f0-run, h=deck*(s+1)/steps, h0=deck*s/steps;
    k.quad(P(f0,g0,h0),P(f0,g1,h0),P(f0,g1,h),P(f0,g0,h),s%2?'#cfc0a0':'#dccdaa');
    k.quad(P(f0,g0,h),P(f0,g1,h),P(f1,g1,h),P(f1,g0,h),boards);
  }
  for (const g of [g0,g1]) {
    k.two(P(1,g,ground),P(.9,g,ground),P(.9,g,skirt),P(1,g,skirt),ivory);
    k.post(at(1.003,g),.1,ground,3.95,red,light?6:8);
    k.post(at(1.003,g),.15,3.95,4.07,cap,light?6:8);
  }
  {
    const A=at(1.003,g0), B=at(1.003,g1);
    const front=frame(datum,api)(A,B), back=frame(datum,api)(B,A), w=front.w;
    front.ledge(.1,w-.1,3.02,3.78,ivory,.045,red);
    back.ledge(.1,w-.1,3.02,3.78,ivory,.045,red);
    front.ledge(.06,w-.06,2.96,3.02,red,.06);
    front.ledge(.06,w-.06,3.78,3.84,red,.06);
    const size=Math.min(.44,(w-.5)/7.32), word=signWriter(datum,api);
    let x=w/2-7.32*size/2;
    for (const part of ['HEY','DEY']) {
      word({xy:(t,d)=>front.xy(t,.045+d)},part,x,3.4-size/2,size,'#8a2f2a',{depth:.02,radius:.085});
      x+=4*1.07*size;
    }
  }
  // The pale centre: a low island, boarded over, with a red kerb.
  for (let i=0;i<M;i++) {
    const t0=i*step, t1=t0+step;
    k.quad(P(inner,t1,ground),P(inner,t0,ground),P(inner,t0,isle),P(inner,t1,isle),'#e9dcbc');
    if (!light) k.quad(P(inner+.003,t1,isle-.14),P(inner+.003,t0,isle-.14),P(inner+.003,t0,isle),P(inner+.003,t1,isle),red);
  }
  k.cap(Array.from({length:M},(_,i)=>at(inner,i*step)),isle,'#cdbf9c');
  // The operator's kiosk: eight sides, a dado, a band of glass and a striped
  // roof drawn out to a point, as fair kiosks of the time were roofed.
  const sides=8, body=k.circle(c,1.5,sides,Math.PI/sides), eave=k.circle(c,2.05,sides,Math.PI/sides);
  k.ring(body,isle,2.05,red);
  k.ring(body,2.05,2.9,'#2f3d44');
  k.ring(body,2.9,3.16,ivory);
  if (!light) k.ring(k.circle(c,1.52,sides,Math.PI/sides),1.98,2.07,cap);
  for (const q of body) k.post(q,.06,isle,3.16,cap,4);
  k.cap(eave,3.16,'#d8caa6',true);
  k.ring(eave,3.16,3.28,red);
  const roofed=k.ccw(eave);
  roofed.forEach((q,i)=>{
    const r=roofed[(i+1)%sides];
    k.tri([...q,3.28],[...r,3.28],[...c,4.5],i%2?'#b2402c':'#e9dfc6');
  });
  k.post(c,.05,4.45,4.95,cap,4);
  k.post(c,.12,4.95,5.15,'#d8b36a',light?6:8);
  // Two tall poles with pennants on the centre, at the end toward Bozo (the card's poles).
  for (const s of [-1,1]) {
    const foot=at(.55,Math.PI+s*.3);
    k.post(foot,.09,isle,9.6,steel,light?6:8);
    api.flags?.fly(foot,datum+9.5,1.7,.9,s<0?'#f3e6c8':'#b43a2c',{sheet:0});
  }
  // The cars: a ring of round tubs with high backs running round the oval
  // platform, a seat across each.
  const count=light?14:20;
  const mat=material();
  const liveries=[wine,blue].map(body=>rideBatch(record.id,mat,light,count/2,({tri,quad,box})=>{
    const n=light?12:16, rim=0xd8b36a;
    const top=t=>.6+.38*Math.max(0,-Math.cos(t))**1.5+.1*Math.max(0,Math.cos(t))**2;
    const p=(t,y)=>[.8*Math.cos(t),y,.54*Math.sin(t)];
    for (let i=0;i<n;i++) {
      const t0=i*tau/n, t1=(i+1)*tau/n, h0=top(t0), h1=top(t1);
      quad(p(t0,.04),p(t1,.04),p(t1,h1-.07),p(t0,h0-.07),body);
      quad(p(t0,h0-.07),p(t1,h1-.07),p(t1,h1),p(t0,h0),rim);
      tri([0,.14,0],p(t0,.14),p(t1,.14),0x3a2a24);
    }
    box(-.56,-.2,.14,.46,-.4,.4,0x5a3a2c,0x6b4534);
    box(-.5,.5,0,.05,-.36,.36,0x2a2420);
  }));
  const mid=(.97+inner)/2, y0=datum+deck+.04, m=new THREE.Matrix4();
  let time=0;
  const duration=46, dwell=12, period=duration+dwell;
  function pose() {
    const {angle}=rideCycle(Math.max(0,Math.min(duration,time-dwell)),duration,3);
    for (let i=0;i<count;i++) {
      const phi=angle+tau*i/count;
      const [e,n]=at(mid,phi);
      const te=-a*Math.sin(phi)*u[0]+b*Math.cos(phi)*v[0], tn=-a*Math.sin(phi)*u[1]+b*Math.cos(phi)*v[1];
      m.makeRotationY(Math.atan2(tn,te)).setPosition(e,y0,-n);
      liveries[i%2].setMatrixAt(i>>1,m);
    }
    for (const mesh of liveries) mesh.instanceMatrix.needsUpdate=true;
  }
  pose();
  for (const mesh of liveries) mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(c[0],datum+1,-c[1]),a+1);
  api.addService(service(dt=>{time=(time+dt)%period; pose();}),liveries);
}

// The Rapids: a tunnel round the loop and, down the side toward the drive,
// the barrel of canvas on hoops that turns on rollers between standards.
export function drawRapids(record,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api);
  const pts=record.parts[0].pts, half=pts.length/2, ground=bottom-datum;
  // The loop was written as two 13-point half circles: recover their centres.
  const c1=mean([pts[0],pts[12]]), c0=mean([pts[13],pts[25]]);
  const R=Math.hypot(pts[6][0]-c1[0],pts[6][1]-c1[1]);
  const L=Math.hypot(c1[0]-c0[0],c1[1]-c0[1]);
  const u=[(c1[0]-c0[0])/L,(c1[1]-c0[1])/L];
  let v=[u[1],-u[0]]; if (v[0]<0) v=[-v[0],-v[1]];
  const mid=mean([c0,c1]);
  const at=(s,t)=>[mid[0]+u[0]*s+v[0]*t, mid[1]+u[1]*s+v[1]*t];
  // A loop point: w runs 0..4 over the west straight, the south turn, the
  // east straight (the barrel) and the north turn; f is the fraction along.
  const S=L/2;
  const loop=(w,r)=>{
    const piece=Math.min(3,Math.floor(w)), f=w-piece;
    if (piece===0) return at(-S+L*f,-r);
    if (piece===1) { const t=Math.PI*f; return at(S+r*Math.sin(t),-r*Math.cos(t)); }
    if (piece===2) return at(S-L*f,r);
    const t=Math.PI*f; return at(-S-r*Math.sin(t),r*Math.cos(t));
  };
  const wall='#3b3a36', roof='#2e2d2a', trim='#c9b07a', track=3.0, h=2.7;
  const per=light?9:18;
  // The tunnel: outer and inner walls with a canopy, everywhere but the barrel.
  for (const piece of [0,1,3]) for (let i=0;i<per;i++) {
    const w0=piece+i/per, w1=piece+(i+1)/per;
    const o0=loop(w0,R), o1=loop(w1,R), n0=loop(w0,R-track), n1=loop(w1,R-track);
    k.quad([...o0,ground],[...o1,ground],[...o1,h],[...o0,h],i%4?wall:'#46443e');
    k.quad([...n1,ground],[...n0,ground],[...n0,h-.35],[...n1,h-.35],wall);
    k.quad([...o0,h],[...o1,h],[...n1,h-.35],[...n0,h-.35],roof);
    k.quad([...o0,h-.28],[...o1,h-.28],[...o1,h],[...o0,h],trim);
  }
  // The pale centre building inside the loop, a plain board over its north end.
  k.box([at(-S+1,-2.5),at(S-1,-2.5),at(S-1,2.2),at(-S+1,2.2)],0,3.3,'#ece2c8','#b9ae95');
  if (!light) for (let s=-S+2.5;s<S-2;s+=2.6) {
    const p=at(s,-2.52), q=at(s+1.2,-2.52);
    k.quad([...q,1.1],[...p,1.1],[...p,2.4],[...q,2.4],'#38403f');
  }
  k.box([at(-S+1.2,-1.6),at(-S+1.5,-1.6),at(-S+1.5,1.6),at(-S+1.2,1.6)],3.3,6.1,'#efe5ca','#9b2f26');
  // Inside the loop, a loading platform along the barrel with a rail.
  const rB=R-1.9, axisY=2.15, radius=1.8;
  const plat=[at(-S+1.4,2.45),at(S-1.4,2.45),at(S-1.4,rB-radius-.15),at(-S+1.4,rB-radius-.15)];
  k.box(plat,0,.62,'#8d7357','#9b7f60');
  for (let s=-S+1.4;s<=S-1.4+1e-6;s+=(L-2.8)/(light?4:8)) k.post(at(s,2.52),.035,.62,1.62,steel,4);
  k.quad([...at(-S+1.4,2.52),1.6],[...at(S-1.4,2.52),1.6],[...at(S-1.4,2.52),1.66],[...at(-S+1.4,2.52),1.66],'#c89c4e');
  // Standards carrying the barrel: an A-frame at each joint, rollers above.
  const units=light?6:10, len=L-.6;
  for (let j=0;j<=units;j++) {
    const s=-len/2+len*j/units;
    for (const side of [-1,1]) {
      const foot=at(s,rB+side*(radius+.1)), head=at(s,rB+side*(radius*.72));
      k.quad([...foot,ground],[...at(s+.12,rB+side*(radius+.1)),ground],[...at(s+.12,rB+side*radius*.72),axisY-.2],[...head,axisY-.2],'#5a4a3c');
    }
    k.box([at(s-.15,rB-radius-.1),at(s+.15,rB-radius-.1),at(s+.15,rB+radius+.1),at(s-.15,rB+radius+.1)],0,.25,'#5a4a3c');
  }
  // The barrel itself turns: canvas units between hoops, a painted band
  // spiralling round it so its turning reads from the drive.
  const facets=light?10:16;
  const barrel=rideBatch(record.id,material(),light,1,({quad})=>{
    for (let j=0;j<units;j++) {
      const x0=-len/2+len*j/units+.06, x1=-len/2+len*(j+1)/units-.06;
      for (let f=0;f<facets;f++) {
        const t0=tau*f/facets, t1=tau*(f+1)/facets;
        const p=(x,t,r)=>[x,r*Math.cos(t),r*Math.sin(t)];
        const tint=((f+2*j)%facets)<2 ? stripe : (f%2?canvas:0xdcd0b2);
        quad(p(x0,t0,radius),p(x1,t0,radius),p(x1,t1,radius),p(x0,t1,radius),tint);
      }
    }
    for (let j=0;j<=units;j++) {
      const x=-len/2+len*j/units;
      for (let f=0;f<facets;f++) {
        const t0=tau*f/facets, t1=tau*(f+1)/facets;
        const p=(dx,t,r)=>[x+dx,r*Math.cos(t),r*Math.sin(t)];
        quad(p(-.08,t0,radius+.09),p(.08,t0,radius+.09),p(.08,t1,radius+.09),p(-.08,t1,radius+.09),hoop);
        quad(p(-.08,t0,radius+.09),p(-.08,t1,radius+.09),p(-.08,t1,radius-.05),p(-.08,t0,radius-.05),hoop);
      }
    }
  });
  const centre=at(0,rB), yaw=Math.atan2(u[1],u[0]), m=new THREE.Matrix4(), spin=new THREE.Matrix4();
  let time=0;
  // The patent's motor is reversible: the barrel runs one way, eases and reverses.
  const period=36, swing=5.2;
  function pose() {
    const angle=swing*(1-Math.cos(tau*time/period));
    m.makeRotationY(yaw).multiply(spin.makeRotationX(angle)).setPosition(centre[0],datum+axisY,-centre[1]);
    barrel.setMatrixAt(0,m); barrel.instanceMatrix.needsUpdate=true;
  }
  pose();
  barrel.boundingSphere=new THREE.Sphere(new THREE.Vector3(centre[0],datum+axisY,-centre[1]),len/2+radius+.5);
  api.addService(service(dt=>{time=(time+dt)%period; pose();}),[barrel]);
}

// The archery course and the high dive on the plot south of the village.
export function drawSeminoleGrounds(record,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api), ground=bottom-datum;
  const [shelter,backstop,...rest]=record.parts;
  const targets=rest.slice(0,6), tank=rest[6];
  // The plot frame: s along the drive (south), t into the plot (west), from
  // the shelter's corners, which the record writes s 4..10, t 10..14.5.
  const [p0,p1,,p3]=shelter.pts;
  const su=[(p1[0]-p0[0])/6,(p1[1]-p0[1])/6], tu=[(p3[0]-p0[0])/4.5,(p3[1]-p0[1])/4.5];
  const O=[p0[0]-4*su[0]-10*tu[0],p0[1]-4*su[1]-10*tu[1]];
  const at=(s,t)=>[O[0]+su[0]*s+tu[0]*t,O[1]+su[1]*s+tu[1]*t];
  const P=(s,t,y)=>[...at(s,t),y];
  const thatch='#b59a5e', pole='#7b6043';
  // The shelter: an open thatched shed like the village's chickees.
  for (const s of [4.3,7,9.7]) for (const t of [10.3,14.2]) k.post(at(s,t),.08,ground,2.2,pole,light?4:5);
  k.box([at(4.4,10.4),at(9.6,10.4),at(9.6,14.1),at(4.4,14.1)],ground,.5,'#8a6f4b','#a68a5e');
  k.two(P(3.6,9.6,2.0),P(10.4,9.6,2.0),P(10.4,12.25,3.9),P(3.6,12.25,3.9),thatch,'#8f7443');
  k.two(P(3.6,12.25,3.9),P(10.4,12.25,3.9),P(10.4,14.9,2.0),P(3.6,14.9,2.0),thatch,'#8f7443');
  k.tri(P(3.6,9.6,2.0),P(3.6,12.25,3.9),P(3.6,14.9,2.0),thatch);
  k.tri(P(10.4,9.6,2.0),P(10.4,14.9,2.0),P(10.4,12.25,3.9),thatch);
  // A rack of bows along the shelter's open side.
  if (!light) for (let s=5;s<9.4;s+=.45) k.quad(P(s,10.5,.5),P(s+.05,10.5,.5),P(s+.05,10.5,2.05),P(s,10.5,2.05),'#6b4a2c');
  // The shooting line and the side ropes on short posts.
  const rope=(a,b,y)=>k.two([...a,y],[...b,y],[...b,y+.04],[...a,y+.04],'#d8ccb0');
  for (let s=8;s<=37;s+=4.83) k.post(at(s,15.5),.05,ground,.95,pole,4);
  rope(at(8,15.5),at(37,15.5),.9);
  for (const s of [7.2,37.8]) {
    for (let t=15.5;t<=63.5;t+=8) k.post(at(s,t),.05,ground,.95,pole,4);
    rope(at(s,15.5),at(s,63.5),.9);
  }
  // The backstop: a wall of straw bales on a low frame.
  const bale=['#c9b98f','#b9a676','#d3c398'];
  for (let row=0;row<(light?2:4);row++) {
    const y0=row*(2.6/(light?2:4)), y1=(row+1)*(2.6/(light?2:4));
    for (let s=7,i=0;s<37;s+=1.5,i++) {
      const off=row%2?.75:0, a0=Math.max(7,s+off-.75), a1=Math.min(37,s+off+.75);
      if (a1-a0<.2) continue;
      k.box([at(a0,64),at(a1,64),at(a1,64.8),at(a0,64.8)],y0,y1,bale[(i+row)%3]);
    }
  }
  // Six targets on easels: gold, red, blue, black and white rings, facing the line.
  const rings=['#f4f1e6','#262626','#2f5d9a','#b83226','#e2b33b'];
  for (const part of targets) {
    const m=mean(part.pts);
    const s=(m[0]-O[0])*su[0]+(m[1]-O[1])*su[1], t=(m[0]-O[0])*tu[0]+(m[1]-O[1])*tu[1];
    for (const ds of [-.55,.55]) k.quad(P(s+ds,t+.35,ground),P(s+ds+.06,t+.35,ground),P(s+ds*.6+.06,t-.05,1.85),P(s+ds*.6,t-.05,1.85),pole);
    k.quad(P(s-.04,t+.5,ground),P(s+.04,t+.5,ground),P(s+.04,t,1.7),P(s-.04,t,1.7),pole);
    const n=light?12:20, cy=1.15;
    for (const [j,tint] of rings.entries()) {
      const r=.62*(1-j/5), d=-.08-j*.004;
      for (let i=0;i<n;i++) {
        const a0=tau*i/n, a1=tau*(i+1)/n;
        k.tri(P(s,t+d,cy),P(s+r*Math.cos(a1),t+d,cy+r*Math.sin(a1)),P(s+r*Math.cos(a0),t+d,cy+r*Math.sin(a0)),tint);
      }
    }
  }
  // The high dive: a round tank, and a guyed steel ladder with a small top board.
  const tc=mean(tank.pts), tr=Math.hypot(tank.pts[0][0]-tc[0],tank.pts[0][1]-tc[1]);
  const ring=k.circle(tc,tr,light?12:20);
  ring.forEach((p,i)=>{
    const q=ring[(i+1)%ring.length];
    k.quad([...p,ground],[...q,ground],[...q,tank.height_m],[...p,tank.height_m],i%2?'#c6c2b4':'#b7b2a2');
    k.quad([...q,ground],[...p,ground],[...p,tank.height_m],[...q,tank.height_m],'#55707a');
  });
  k.cap(ring,tank.height_m-.25,'#4c6a73');
  const top=21.3, foot=[tc[0]-(tr+1.1)*tu[0],tc[1]-(tr+1.1)*tu[1]];
  for (const ds of [-.3,.3]) k.post([foot[0]+su[0]*ds,foot[1]+su[1]*ds],.04,ground,top,steel,4);
  if (!light) for (let y=.4;y<top;y+=.9) k.box([[foot[0]-su[0]*.3-.02*tu[0],foot[1]-su[1]*.3-.02*tu[1]],[foot[0]+su[0]*.3-.02*tu[0],foot[1]+su[1]*.3-.02*tu[1]],
    [foot[0]+su[0]*.3+.02*tu[0],foot[1]+su[1]*.3+.02*tu[1]],[foot[0]-su[0]*.3+.02*tu[0],foot[1]-su[1]*.3+.02*tu[1]]],y,y+.04,steel);
  const board=[[foot[0]-su[0]*.4,foot[1]-su[1]*.4],[foot[0]+su[0]*.4,foot[1]+su[1]*.4],
    [foot[0]+su[0]*.4+tu[0]*1.3,foot[1]+su[1]*.4+tu[1]*1.3],[foot[0]-su[0]*.4+tu[0]*1.3,foot[1]-su[1]*.4+tu[1]*1.3]];
  k.box(board,top,top+.08,'#c9b38a');
  // Guy wires to four anchors, thin enough to read as cables.
  for (const [ds,dt] of [[-6,-5],[6,-5],[-6,5],[6,5]]) {
    const anchor=[foot[0]+su[0]*ds+tu[0]*dt,foot[1]+su[1]*ds+tu[1]*dt];
    k.two([...foot,top-.6],[...foot,top-.5],[...anchor,ground+.1],[...anchor,ground+.05],'#4a4d50');
  }
}
