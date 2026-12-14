// The Dance Ship, April plan image 3. The outline is clockwise, starting
// at the lake end. The two dashed cross sections carry a second storey.
import { facadeFrame } from './exhibition-facades-1933.js';

const enamel='#f8efd8', shade='#28313e', blue='#244a5e', red='#ae4027';
const bronze='#b48046', glass='#46606a', timber='#ba966b';
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

export function drawDanceShip(record,datum,bottom,api) {
  const {light,strip,vertex,slab}=api, frame=facadeFrame(datum,api);
  const {pts,height_m:deck,wall,roof}=record.parts[0];
  const [a,b,c,d,e,f]=pts;
  const bow=14*.3048, upper=deck+3.15, at=y=>datum+y;
  const left=t=>mix(a,f,t), right=t=>mix(b,c,t);
  // Fractions of the straight sides measured from the stern to the bow break.
  const houses=[[.20,.34],[.91,1]];

  function rail(p,q,y) {
    const {w,panel}=frame(p,q);
    const bays=Math.ceil(w/(light ? 3.2 : 1.75));
    // Both faces are visible above the deck.
    for (const face of [panel,frame(q,p).panel]) {
      face(0,w,y+.93,y+1.03,bronze,0);
      if (!light) face(0,w,y+.46,y+.52,enamel,0);
      for (let i=0;i<=bays;i++) {
        const x=(w-.09)*i/bays;
        face(x,x+.09,y,y+.93,enamel,0);
      }
    }
  }

  function port({xy},x,y) {
    const n=light ? 8 : 14;
    function disc(r,out,tint) {
      const point=t=>vertex(xy(x+r*Math.cos(t),out),at(y+r*Math.sin(t)),tint);
      for (let i=0;i<n;i++) {
        vertex(xy(x,out),at(y),tint);
        point(2*Math.PI*i/n);
        point(2*Math.PI*(i+1)/n);
      }
    }
    disc(.49,.04,bronze);
    disc(.39,.072,shade);
    if (!light) disc(.33,.093,glass);
  }

  function windows(face,y,h,count,door=false) {
    const {w,panel,ledge}=face;
    const step=(w-.72)/count;
    for (let i=0;i<count;i++) {
      const x=.36+i*step, mid=x+step/2;
      const sill=door && i===Math.floor(count/2) ? deck : y;
      panel(x+.10,x+step-.10,sill,h,shade,.026);
      if (light) continue;
      panel(x+.19,x+step-.19,sill+.10,h-.42,glass,.044);
      panel(x+.19,x+step-.19,h-.34,h-.10,'#6e8c93',.044);
      panel(mid-.045,mid+.045,sill,h,wall,.067);
      panel(x+.09,x+step-.09,h-.42,h-.34,wall,.072);
    }
    if (door) {
      const gap=.36+Math.floor(count/2)*step;
      ledge(.24,gap,y-.13,y,blue,.18);
      ledge(gap+step,w-.24,y-.13,y,blue,.18);
    } else ledge(.24,w-.24,y-.13,y,blue,.18);
    ledge(.16,w-.16,h,h+.17,enamel,.42,bronze);
  }

  function entrance(face) {
    const {w,panel,ledge}=face, mid=w/2;
    panel(mid-1.75,mid+1.75,0,2.98,shade,.065);
    for (const dx of [-1.66,0,1.66]) {
      const x=mid+dx;
      ledge(x-.065,x+.065,0,2.98,bronze,.19);
    }
    for (const side of [-1,1]) {
      const centre=mid+side*.83, handle=mid+side*.19;
      panel(centre-.63,centre+.63,.77,2.43,glass,.09);
      if (light) continue;
      panel(centre-.63,centre+.63,2.52,2.84,'#6e8c93',.09);
      panel(centre-.63,centre+.63,.14,.61,blue,.09);
      ledge(handle-.03,handle+.03,.89,1.47,bronze,.17);
    }
    ledge(mid-2.06,mid+2.06,2.98,3.25,red,1.08,bronze);
  }

  // Split the deck along the step down to the 14-foot bow. Keep the
  // six traced vertices, including the two unequal facets at the nose.
  // Run the boards along the long axis of the exposed dance floor.
  const boards=light ? 1 : 68;
  for (let i=0;i<boards;i++) {
    const t=i/boards, u=(i+1)/boards;
    slab([mix(a,b,t),mix(f,c,t),mix(f,c,u),mix(a,b,u)],at(deck),i%2 ? '#b59065' : timber);
  }
  slab([f,e,d,c],at(bow),timber);
  strip(f,c,at(bow),at(deck),wall);
  for (const [p,q,h] of [[a,f,deck],[c,b,deck],[b,a,deck],[f,e,bow],[e,d,bow],[d,c,bow]]) {
    const face=frame(p,q), {w,ledge}=face;
    strip(p,q,bottom,at(.68),blue);
    strip(p,q,at(.68),at(.83),red);
    strip(p,q,at(.83),at(h-.52),wall);
    strip(p,q,at(h-.52),at(h-.22),blue);
    strip(p,q,at(h-.22),at(h),enamel);
    ledge(0,w,h-.22,h,enamel,.21);
    if (h===deck) {
      windows(face,1.21,3.73,Math.round(w/3.1));
    } else {
      if (p===e) {
        for (const t of [.24,.5,.76]) port(face,t*w,2.15);
      } else {
        entrance(face);
        for (const t of [.16,.84]) port(face,t*w,2.15);
      }
      rail(p,q,h);
    }
  }

  rail(b,a,deck);
  for (const [lo,hi] of [[0,houses[0][0]],[houses[0][1],houses[1][0]]]) {
    rail(left(lo),left(hi),deck);
    rail(right(hi),right(lo),deck);
  }
  for (const [lo,hi] of houses) {
    const ring=[left(lo),left(hi),right(hi),right(lo)];
    ring.forEach((p,i)=>{
      const q=ring[(i+1)%4], face=frame(p,q), {w,ledge}=face;
      strip(p,q,at(deck),at(upper-.39),wall);
      strip(p,q,at(upper-.39),at(upper-.19),red);
      strip(p,q,at(upper-.19),at(upper),enamel);
      const door=(lo===houses[0][0] && i===1) || (lo===houses[1][0] && i===3);
      windows(face,deck+.81,upper-.66,door ? 9 : Math.round(w/2.1),door);
      ledge(0,w,upper-.19,upper,enamel,.25);
    });
    slab(ring,at(upper),roof);
  }
}
