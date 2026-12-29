// SPDX-License-Identifier: GPL-3.0-or-later
// The open Intramural cars, not the enclosed Alley L coaches. Compare
// Electrical Review (Sept 9 1893) pp. 35–36 and Higinbotham p. 311.
// +Z leads. Railheads are y=0. The 46 ft bodies have a 47 ft pitch.
const sides=[-1,1], pi=Math.PI;
const ft=.3048, pitch=47*ft, end=23*ft;
const black='#292428', steel='#605b56', tire='#958e83', iron='#423e3b';
const body='#7b4129', dark='#552c20', oak='#985832', shadow='#43231c', pine='#b27543';
const brass='#c4944d', glass='#f7ebc9', canvas='#c1aa8c', edge='#775d49', shade='#977455';

/** T-4414: the cars' pitch (m, coupled), and the cross benches a car carries: { z, face } in the car
 * frame (face +1: the sitter looks toward +z, the way the train leads), seat top SEAT_Y over the rail. */
export const CAR_PITCH=pitch, SEAT_Y=1.506, SEAT_X=Object.freeze([-.885,-.295,.295,.885]);
export const BENCHES=Object.freeze((()=>{
  const step=12.32/7, out=[];
  for(let i=-3;i<=3;i++) for(const a of sides) out.push(Object.freeze({z:i*step+(step/2-.289)*a,face:-a}));
  return out;
})());
/** T-4414: the bays (car frame z of each gate, seven a car), the gate's half opening, where its
 * leaf runs (x, outside the side) and how far it slides back. */
export const BAY_STEP=12.32/7, BAYS=Object.freeze([-3,-2,-1,0,1,2,3].map(i=>i*BAY_STEP));
export const GATE_HALF=.283, GATE_X=1.334, GATE_TRAVEL=.58;
/**
 * One sliding gate's leaf at the origin (T-4414), its face on x: a framed oak panel with its
 * two brass handles. Placed at (GATE_X, 0, bay z + open * GATE_TRAVEL) on the platform side.
 */
export function drawGateLeaf(g,light) {
  const {box,rod}=g;
  box([0,1.528,0],[.026,.868,.566],body);
  box([.012,1.532,0],[.012,.705,.453],oak);
  if(light) return;
  box([-.012,1.532,0],[.012,.705,.453],oak);
  for(const h of [1.656,1.852]) box([.02,h,.169],[.01,.056,.082],brass);
  rod([.032,1.656,.169],[.032,1.852,.169],.023,.023,brass,5,true);
}
/** T-4414: the wheels' radius and where each car's axles stand (car frame, +z leads). */
export const WHEEL_R=.407;
export const axlesOf=motor=>{
  const wb=motor ? .898 : .835;
  return [-1,1].flatMap(a=>[-1,1].map(b=>a*4.672+b*wb));
};
/**
 * One wheelset at the origin, its axle on x, to be turned about x (T-4414, Kevin 2026-12-06: every
 * wheel turns with its vehicle). The web carries four lighter bosses so the turn shows.
 */
export function drawWheelset(g,light) {
  const {rod,tri}=g, r=WHEEL_R;
  rod([-.963,0,0],[.963,0,0],.094,.094,steel,6,false);
  for(const t of sides) {
    const n=light?8:12;
    rod([t*.686,0,0],[t*.818,0,0],r,r,tire,n,true);
    if(!light) rod([t*.663,0,0],[t*.687,0,0],r+.022,r+.022,iron,8,false);
    const f=j=>[t*.821,.347*Math.cos(j*2*pi/n),.347*t*Math.sin(j*2*pi/n)];
    for(let i=0;i<n;i++) tri([t*.821,0,0],f(i),f(i+1),black);
    for(let k=0;k<4;k++) {
      const a=k*pi/2+.4;
      rod([t*.83,.12*Math.cos(a),.12*Math.sin(a)],[t*.83,.3*Math.cos(a),.3*Math.sin(a)],.028,.028,tire,4,false);
    }
  }
}

/**
 * The four-car train (as parked before T-4414), or with `car` one car at the origin: 'motor' (the
 * leading car, the motorman's platform at +z) or 'trailer'. `wheels: false` leaves the wheelsets
 * to drawWheelset.
 */
export function drawTrain(g,light,{car=null,wheels=true,gates=true}={}) {
  const {box,rod,quad,tri}=g;
  const floor=1.055, sill=1.992, rail=3.395;
  let center;
  const p=(x,y,z)=>[x,y,z+center];
  const rect=(x,y,z,w,h,d,c)=>box(p(x,y,z),[w,h,d],c);
  const bar=(a,b,r,c,n=4,cap=false)=>rod(p(...a),p(...b),r,r,c,n,cap);
  function panel(x,z,w,y,h,c) {
    const d=w*Math.sign(x)/2;
    quad(p(x,y,z+d),p(x,y,z-d),p(x,h,z-d),p(x,h,z+d),c);
  }
  function front(z,w,y,h,c) {
    const a=Math.sign(z)*w/2;
    quad(p(-a,y,z),p(a,y,z),p(a,h,z),p(-a,h,z),c);
  }
  // The service rails are standard gauge. Tires bear on the heads and
  // flanges run inside them. The lead car has four traction motors.
  function truck(z,motor) {
    const wb=motor ? .898 : .835,r=.407;
    rect(0,.761,z,1.96,.19,.51,black);
    for(const a of sides) {
      const u=z+a*wb;
      if(wheels) bar([-.963,r,u],[.963,r,u],.094,steel,6);
      if(motor) {
        const v=u-a*.271;
        bar([-.49,.454,v],[.49,.454,v],.307,iron,light?6:10,true);
        bar([.36,r,u],[.548,r,u],.291,black,light?6:10,true);
      }
      for(const t of sides) {
        const n=light?8:12;
        if(wheels) bar([t*.686,r,u],[t*.818,r,u],r,tire,n,true);
        if(wheels && !light) {
          bar([t*.663,r,u],[t*.687,r,u],r+.022,iron,8,false);
          for(let i=0;i<n;i++) {
            const f=j=>p(t*.82,r+.347*Math.cos(j*2*pi/n),u+.347*t*Math.sin(j*2*pi/n));
            tri(p(t*.82,r,u),f(i),f(i+1),black);
          }
        }
        rect(t*.948,r,u,.229,.233,.277,black);
        if(!light) {
          rect(t*1.071,r+.039,u,.025,.178,.222,steel);
          panel(t*1.086,u,.252,r+.081,r+.12,tire);
        }
      }
    }
    for(const a of sides) {
      const x=a*.97;
      rect(x,.602,z,.11,.115,wb*2+.42,iron);
      rect(x,.265,z,.094,.079,wb*2+.2,steel);
      rect(x,.487,z,.21,.351,.546,black);
      if(light) continue;
      for(const d of sides) {
        const u=z+wb*d;
        bar([x,.485,u+d*.16],[x,.742,z+.36*d],.059,steel);
        rect(x,.533,z+.293*d,.095,.48,.072,steel);
        // Coil seats and the retaining lip at the base of each spring.
        for(let k=0;k<4;k++) panel(x*1.108,z+.123*d,.159,.36+.056*k,.391+.056*k,steel);
      }
      rect(x,.754,z,.128,.075,.748,steel);
      // The two long equalizers are visible below the side sills.
      for(const t of sides) {
        const l=z+t*wb;
        bar([x*1.14,.435,l],[x*1.14,.25,z+t*.36],.049,steel);
        bar([x*1.14,.65,l],[x*1.14,.435,l],.045,iron);
      }
      rect(x*1.14,.25,z,.092,.068,.761,steel);
    }
  }

  function underframe(motor) {
    rect(0,floor-.085,0,2.62,.17,end*2-.13,dark);
    rect(0,floor-.011,0,2.48,.023,end*2-.21,oak);
    for(const a of sides) {
      truck(a*4.672,motor);
      rect(1.154*a,.825,0,.119,.155,end*2-.301,black);
      rect(1.22*a,.952,0,.127,.056,end*2-.171,brass);
      rect(0,.755,a*(end-.09),2.28,.211,.182,iron);
      rect(0,.744,a*end,.248,.164,.284,black);
      if(!light) {
        const x=a*.926;
        for(const d of sides) {
          bar([x,.817,3.32*d],[x,.41,1.69*d],.033,steel);
          bar([x,.413,1.69*d],[x,.817,1.69*d],.041,black);
        }
        bar([x,.41,-1.69],[x,.41,1.69],.033,steel);
        rect(x,.41,0,.11,.112,.303,iron);
        rect(0,.849,a*(end-.173),2.39,.055,.309,steel);
      }
    }
    if(!light) bar([.49,.677,-1.05],[.49,.677,.74],.188,iron,9,true);
  }

  // Low transverse barrel roof. Rounded corners return over the passenger
  // gates with a dark soffit and a narrow gold line under the eaves.
  function roof() {
    const n=light?8:16;
    const at=(i,a,h)=> {
      const x=2*i/n-1;
      return p(x*1.402,h-.263*x*x,a*(end+.059-.127*x**6));
    };
    for(let i=0;i<n;i++) {
      const a=at(i,1,3.79),b=at(i+1,1,3.79),c=at(i+1,-1,3.79),d=at(i,-1,3.79);
      quad(a,b,c,d,i%3===1?'#bba387':canvas);
      quad(at(i,-1,3.674),at(i+1,-1,3.674),at(i+1,1,3.674),at(i,1,3.674),shade);
      for(const s of sides) {
        const j=s>0?i:i+1,k=s>0?i+1:i;
        quad(at(j,s,3.674),at(k,s,3.674),at(k,s,3.79),at(j,s,3.79),edge);
        quad(at(j,s,3.604),at(k,s,3.604),at(k,s,3.673),at(j,s,3.673),dark);
        if(!light) tri(at(k,s,3.604),at(j,s,3.604),at(i+.5,s,3.526),brass);
      }
    }
    for(const a of sides) {
      rect(a*1.35,3.455,0,.11,.151,end*2-.136,edge);
      panel(a*1.412,0,end*2-.143,3.396,3.425,brass);
      rect(a*1.235,3.324,0,.128,.157,end*2-.334,dark);
      // The scalloped valance runs between the gate posts.
      const x=a*1.298;
      for(let j=0;j<91;j++) {
        const t=(j-45)*.148;
        tri(p(x,3.251,t-.074*a),p(x,3.251,t+.074*a),p(x,3.184,t),canvas);
      }
      if(light) continue;
      // Narrow transverse seams in the roof covering.
      for(let j=1;j<9;j++) {
        const z=.2+(j-4.5)*1.473;
        for(let i=0;i<6;i++) {
          const x=1.402*a*i/6,u=1.402*a*(i+1)/6;
          const v=(x,t)=>p(x,3.801-.1336*x*x,z+.017*t*a);
          quad(v(x,1),v(u,1),v(u,-1),v(x,-1),shade);
        }
      }
    }
  }

  // Open crossbench seating. Each pair faces the aisle reached through
  // the sliding side gates, leaving a view right through the carriage.
  function bench(z,s) {
    rect(0,1.468,z,2.36,.075,.371,oak);
    const a=z+.179*s,b=z+.246*s;
    quad(p(-1.181,1.48,a),p(1.181,1.48,a),p(1.181,1.935,b),p(-1.181,1.935,b),body);
    if(light) return;
    rect(0,1.945,b,2.363,.051,.07,pine);
    for(let i=0;i<3;i++) {
      const h=1.557+i*.125,u=a+s*(h-1.48)*.147;
      quad(p(-1.171,h,u-.012),p(1.171,h,u-.012),p(1.171,h+.024,u-.007),p(-1.171,h+.024,u-.007),dark);
    }
    for(const t of sides) rect(.918*t,1.264,z,.055,.348,.29,iron);
  }

  function bay(z,step) {
    for(const a of sides) {
      bench(z+(step/2-.289)*a,a);
      const w=step-.063;
      // T-4414: without `gates` the platform side (+x) is left open where each gate stands,
      // its leaf drawn apart (drawGateLeaf) to slide back while the train stands.
      const open=!gates && a>0;
      const side=(x,w,y,h,c)=>{
        if(!open) return panel(x,z,w,y,h,c);
        const r=(w/2-GATE_HALF)/2, c0=(w/2+GATE_HALF)/2;
        for(const s of sides) panel(x,z+s*c0,2*r,y,h,c);
      };
      side(1.269*a,w,floor,sill,body);
      side(1.236*a,w,floor,sill,dark);
      side(1.283*a,w,1.88,sill,pine);
      side(1.288*a,w,1.127,1.154,brass);
      const x=a*1.298;
      rect(a*1.238,2.172,z-step/2,.118,2.247,.109,dark);
      if(open) for(const s of sides) rect(a*1.246,sill,z+s*(w/2+GATE_HALF)/2,.109,.075,w/2-GATE_HALF,oak);
      else rect(a*1.246,sill,z,.109,.075,w,oak);
      if(light) {
        if(!open) {
          panel(x,z,.551,1.096,1.949,dark);
          panel(1.306*a,z,.467,1.152,1.863,oak);
        }
        for(const q of sides) panel(x,z+q*step*.324,.443,1.224,1.818,oak);
        continue;
      }
      // Recessed margins and projecting handles show each sliding gate.
      if(!open) {
        panel(x,z,.566,1.094,1.962,shadow);
        panel(1.306*a,z,.453,1.18,1.885,oak);
      }
      for(const s of sides) {
        const d=z+s*.275;
        rect(x,1.517,d,.041,.85,.059,edge);
        panel(x,z+s*step*.324,.4,1.219,1.811,oak);
        panel(a*1.306,z+s*step*.324,.338,1.266,1.764,body);
        panel(a*1.288,z+s*step*.414,.033,1.141,1.881,dark);
        rect(a*1.255,3.224,z+s*step*.412,.142,.145,.151,oak);
      }
      if(!open) {
        for(const h of [1.656,1.852]) panel(a*1.313,z+.169,.082,h-.028,h+.028,brass);
        bar([a*1.326,1.656,z+.169],[a*1.326,1.852,z+.169],.023,brass,5,true);
      }
      // White incandescent bulbs high on both sides of the open car.
      rect(a*1.12,3.298,z,.15,.078,.126,brass);
      g.lathe(p(a*1.11,3.13,z),[[0,0],[.051,.064],[.116,.042],[.15,.043]],glass,5);
    }
  }

  function platform(s,motor) {
    const z=s*(end-.164);
    rect(0,1.504,z,2.426,.92,.1,body);
    front(z+s*.059,2.411,1.143,1.2,brass);
    rect(0,1.967,z,2.499,.081,.136,pine);
    for(const a of sides) {
      rect(a*1.2,2.166,z,.106,2.22,.105,dark);
      rect(a*1.212,1.513,z-s*.318,.093,.899,.632,body);
      if(light) continue;
      rect(a*1.2,1.974,z-s*.327,.113,.065,.658,pine);
      rect(a*.762,1.545,z+s*.06,.684,.524,.033,dark);
      rect(a*.762,1.545,z+s*.08,.609,.454,.021,oak);
      bar([a*1.066,3.245,z],[a*1.066,3.245,z-.137*s],.109,brass,7,true);
      rect(a*.746,.736,z+s*.163,.35,.161,.142,black);
    }
    if(!motor) return;
    // Small motorman's position and a low box lamp on the leading apron.
    rect(.41,1.58,z-.289,.406,.922,.391,iron);
    bar([.402,1.99,z-.306],[.402,2.25,z-.306],.034,brass,7);
    bar([.405,2.247,z-.306],[.186,2.247,z-.288],.028,oak,7);
    rect(0,1.447,z+.147,.562,.639,.192,black);
    // T-4792. Seat the brass rim in the lamp box (front at .243).
    // Turn the lathe from +y to +z and share the glass boundary instead
    // of stacking two capped cylinders with daylight behind the first.
    const lens=p(0,1.458,z);
    const forward={x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2};
    const segments=light?12:16;
    g.lathe(lens,[[.24,.228],[.302,.204]],brass,segments,forward);
    g.lathe(lens,[[.302,.204],[.282,.182]],black,segments,forward);
    if(!light) g.lathe(lens,[[.282,.182],[.303,.142]],'#b4925f',segments,forward);
    g.lathe(lens,[light?[.282,.182]:[.303,.142],[.311,0]],glass,segments,forward);
    if(!light) {
      for(const a of sides) {
        bar([a*.287,1.24,z+.122],[a*.287,1.697,z+.122],.067,iron,6,true);
        rect(a*.315,1.447,z+.077,.058,.346,.092,steel);
        bar([a*.08,1.762,z+.114],[a*.08,1.924,z+.114],.019,brass,6);
      }
      rect(0,1.924,z+.114,.206,.036,.041,brass);
    }
    for(const a of sides) {
      rect(a*1.157,2.587,z-.813,.24,1.254,.203,shade);
      for(let j=0;j<4;j++) panel(a*1.285,z-.881+j*.045,.013,1.988,3.163,canvas);
      bar([a*.724,.78,z],[a*.808,.322,z+.225],.046,iron);
    }
    rect(0,.316,z+.225,1.826,.115,.084,black);
  }

  for(let k=0;k<4;k++) {
    if(car && k!==(car==='motor' ? 3 : 0)) continue;
    const motor=k===3;
    center=car ? 0 : (k-1.5)*pitch;
    underframe(motor);
    roof();
    const step=12.32/7;
    for(let i=-3;i<=3;i++) bay(i*step,step);
    for(const a of sides) {
      rect(a*1.238,2.172,6.16,.118,2.247,.109,dark);
      platform(a,motor&&a>0);
    }
  }
}
