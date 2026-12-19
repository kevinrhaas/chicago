// T-4419. The Seminole Indian Village and Alligator Farm on the Midway. The
// April map draws the plot (Florida Alligator Show) with bleachers and a booth
// on the drive; The Billboard (June 3, 1933, p. 61) names the show and its
// grass huts, palmettos and coconut palms; the guide (p. 122) has young men
// diving into tanks to wrestle alligators. The huts follow the open, thatched
// chickee of the Florida villages. Their places, the pool and the banners are
// reconstructed (L-1933-seminole-village-4419). No villager is shown.
import { meshKit } from './island-south-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const thatch='#b59a5e', thatchDark='#8f7443', pole='#7b6043';
const banner='#2f5a3a', letter='#f3e4bd';

export function drawSeminole(record,datum,bottom,api) {
  const {light}=api;
  const k=meshKit(datum,api), word=signWriter(datum,api);
  const parts=record.parts;
  // The village frame: s runs south along the front on the drive, t west
  // into the plot. Read it from the first screen so it follows the data.
  const front=parts[0].pts, back=parts[1].pts;
  const a0=front[0], a1=back[1];
  const L=Math.hypot(a1[0]-a0[0],a1[1]-a0[1]);
  const u=[(a1[0]-a0[0])/L,(a1[1]-a0[1])/L], w=[u[1],-u[0]];
  // The first screen begins 0.2 m along and 0.6 m in from the front line.
  const o=[a0[0]-.2*u[0]-.6*w[0],a0[1]-.2*u[1]-.6*w[1]];
  const at=(s,t)=>[o[0]+u[0]*s+w[0]*t,o[1]+u[1]*s+w[1]*t];
  const P=(s,t,y)=>[...at(s,t),y];
  const q=(s0,s1,t0,t1)=>[at(s0,t0),at(s1,t0),at(s1,t1),at(s0,t1)];

  // Thatched screens along the front, with painted banners toward the drive.
  for (const part of parts.slice(0,2)) k.box(part.pts,0,part.height_m,'#a98a55',thatch);
  // The drive face looks east, so a reader there has the south on the left:
  // the face's x runs against s, and its depth comes out toward the drive.
  const driveFace=t=>({xy:(x,d)=>at(-x,t-d)});
  const centred=(sc,text,size)=>-sc-size*((text.length-1)*1.07+.9)/2;
  const sign=(s0,s1,y0,y1,text,size,tint=banner)=>{
    k.quad(P(s1,.5,y0),P(s0,.5,y0),P(s0,.5,y1),P(s1,.5,y1),tint);
    word(driveFace(.5),text,centred((s0+s1)/2,text,size),(y0+y1)/2-size/2,size,letter,{depth:.06});
  };
  sign(1.2,8.6,1.4,2.8,'FLORIDA',.75,'#7a3a24');
  sign(28,40.5,1.4,2.8,'ALLIGATORS',.8,'#7a3a24');
  // A gateway over the ticket booth, its board naming the show.
  for (const s of [9.8,26.2]) k.post(at(s,1.1),.16,0,5.6,pole,light?5:7);
  k.box(q(9.6,26.4,.95,1.25),4.0,5.45,banner);
  word(driveFace(.95),'SEMINOLE INDIAN VILLAGE',centred(18,'SEMINOLE INDIAN VILLAGE',.52),4.78,.52,letter,{depth:.06});
  word(driveFace(.95),'ALLIGATOR FARM',centred(18,'ALLIGATOR FARM',.48),4.12,.48,letter,{depth:.06});
  k.two(P(9.4,.55,5.45),P(26.6,.55,5.45),P(26.6,1.1,5.95),P(9.4,1.1,5.95),thatch,thatchDark);
  k.two(P(9.4,1.65,5.45),P(9.4,1.1,5.95),P(26.6,1.1,5.95),P(26.6,1.65,5.45),thatch,thatchDark);

  // Bleachers round three sides of the pool, rising away from the water.
  const rows=4, seat='#9b8a6c';
  const bleach=(s0,s1,t0,t1,axis)=>{
    for (let i=0;i<rows;i++) {
      const f0=i/rows, f1=(i+1)/rows, y=2.6*(i+1)/rows;
      const band=axis==='t'
        ? q(s0,s1,t0+(t1-t0)*f0,t0+(t1-t0)*f1)
        : axis==='s+' ? q(s0+(s1-s0)*f0,s0+(s1-s0)*f1,t0,t1)
          : q(s1-(s1-s0)*f1,s1-(s1-s0)*f0,t0,t1);
      k.box(band,0,y,'#7f6f55',seat);
    }
  };
  bleach(9,31,22,26,'t');
  bleach(9,13,9,22,'s-');
  bleach(27,31,9,22,'s+');
  // The pool: a concrete kerb and still, dark water.
  const kerb='#b9b2a0';
  k.box(q(13,27,10.2,10.8),0,.55,kerb);
  k.box(q(13,27,21.2,21.8),0,.55,kerb);
  k.box(q(13,13.6,10.8,21.2),0,.55,kerb);
  k.box(q(26.4,27,10.8,21.2),0,.55,kerb);
  k.cap(q(13.6,26.4,10.8,21.2),.32,'#4c6a63');
  // Alligators basking on the kerb and in the water: low dark bodies.
  const gators=light
    ? [[16,13,.4,.6],[22,18,.36,2.2]]
    : [[16,13,.4,.6],[22,18,.36,2.2],[19,15.5,.36,-1.2],[14.2,19,.6,1.6],[25.2,12.5,.6,-.2],[20.5,21.5,.6,3]];
  for (const [s,t,y,ang] of gators) {
    const c=Math.cos(ang), sn=Math.sin(ang);
    const shape=[[-1.35,0],[-.7,.16],[0,.3],[.6,.24],[1.05,.1],[1.25,0],[1.05,-.1],[.6,-.24],[0,-.3],[-.7,-.16]];
    const pts=shape.map(([x,z])=>at(s+x*c-z*sn,t+x*sn+z*c));
    k.box(pts,y,y+.22,'#3b4630','#46523a');
  }
  // Chickees: posts, a raised floor and a steep thatched roof, open-sided.
  for (const part of parts.slice(5)) {
    const p=k.ccw(part.pts);
    // Order the plan so the long sides run from p[0] to p[1] and p[3] to p[2].
    const d01=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]), d12=Math.hypot(p[2][0]-p[1][0],p[2][1]-p[1][1]);
    const [A,B,C,D]=d01>=d12 ? p : [p[1],p[2],p[3],p[0]];
    const mix=(x,y,f)=>[x[0]+(y[0]-x[0])*f,x[1]+(y[1]-x[1])*f];
    const corner=(f,g)=>mix(mix(A,B,f),mix(D,C,f),g);
    for (const f of [.06,.5,.94]) for (const g of [.08,.92]) k.post(corner(f,g),.09,0,2.35,pole,light?4:5);
    k.box([corner(.03,.05),corner(.97,.05),corner(.97,.95),corner(.03,.95)],.72,.84,'#8a6f4b','#a68a5e');
    const ext=(f,g)=>corner(f,g);
    const eL=[ext(-.08,-.16),ext(1.08,-.16)], eR=[ext(1.08,1.16),ext(-.08,1.16)];
    const r0=[...ext(-.1,.5),part.height_m], r1=[...ext(1.1,.5),part.height_m];
    const e=2.15;
    k.two([...eL[0],e],[...eL[1],e],r1,r0,thatch,thatchDark);
    k.two([...eR[0],e],[...eR[1],e],r0,r1,thatch,thatchDark);
    // Open gable ends, thatch on both faces.
    k.tri([...eL[0],e],r0,[...eR[1],e],thatch); k.tri([...eL[0],e],[...eR[1],e],r0,thatchDark);
    k.tri([...eL[1],e],[...eR[0],e],r1,thatch); k.tri([...eL[1],e],r1,[...eR[0],e],thatchDark);
  }
}
