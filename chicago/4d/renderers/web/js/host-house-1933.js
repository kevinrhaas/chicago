// T-4602. The Illinois Host House's low walls. Guide p. 90 and View Book leaf 12:
// silver sheets divided by upright battens, a wavy line under the coping, small
// square windows in threes high on the wings, and a broad pale pier between the
// tower's gold faces. No picture shows the west (back) side: its windows and doors
// repeat the pictured ones (L-1933-host-house-back-4602). See ISLAND-EXHIBITS.md.
import { openWall, shopGlass, deepDoors } from './exhibit-halls-1933.js';

const milk='#faf6e8', silver='#d2d5ce', pewter='#959f9d', shade='#5d6769', gold='#ba8a3b';
const deep=.28;

function battens({panel,w},lo,hi,holes,light) {
  const n=Math.max(1,Math.round(w/(light?1.5:1.05)));
  for (let k=0;k<=n;k++) {
    const x=Math.min(w-.04,Math.max(.04,w*k/n));
    let y=lo;
    for (const h of holes.filter(h=>h.l-.12<x&&h.r+.12>x).sort((a,b)=>a.lo-b.lo)) {
      if (h.lo-.08>y) panel(x-.03,x+.03,y,h.lo-.08,pewter,.03);
      y=h.hi+.08;
    }
    if (hi>y) panel(x-.03,x+.03,y,hi,pewter,.03);
  }
}

// The scalloped line below the coping, and the coping itself.
function coping({panel,ledge,xy,w},datum,h,{vertex,light}) {
  ledge(0,w,h-.14,h,milk,.09,silver);
  if (light) return panel(0,w,h-.44,h-.4,shade,.035);
  const n=Math.max(1,Math.round(w/.62));
  for (let k=0;k<n;k++) for (let j=0;j<4;j++) {
    const at=t=>[w*(k+t)/n,h-.36-.12*Math.sin(Math.PI*t)];
    const [a,ya]=at(j/4),[b,yb]=at((j+1)/4);
    for (const [x,y] of [[a,ya-.035],[b,yb-.035],[b,yb],[a,ya-.035],[b,yb],[a,ya]]) vertex(xy(x,.035),datum+y,shade);
  }
}

function sill({ledge,panel},hole) {
  ledge(hole.l-.08,hole.r+.08,hole.lo-.09,hole.lo,milk,.12,pewter);
  for (const x of [hole.l-.04,hole.r+.04]) panel(x-.04,x+.04,hole.lo,hole.hi,milk,.045);
  panel(hole.l-.08,hole.r+.08,hole.hi,hole.hi+.08,milk,.045);
}

/** One wall from the foot to its coping. windows: metres from its left end to the
 * middle of each group of three; door: the middle of a pair of doors. */
export function hostWall(face,datum,bottom,h,api,{windows=[],door,lo=1.15,hi=2.65}={}) {
  const holes=windows.flatMap(x=>[-1.12,0,1.12].map(d=>({l:x+d-.4,r:x+d+.4,lo,hi})));
  if (door!==undefined) holes.push({l:door-1.15,r:door+1.15,lo:.05,hi:2.62,door:true});
  openWall(face,datum,bottom,h,holes,silver,api,{deep,reveal:'#b9beb8'});
  for (const hole of holes) {
    if (!hole.door) {
      shopGlass(face,hole,api,{deep,pitch:.42,bar:milk});
      sill(face,hole);
      continue;
    }
    deepDoors(face,hole,api,{deep});
    const {ledge,panel}=face;
    // Fluted piers and a flat canopy as at the pictured entrances.
    for (const side of [-1,1]) {
      const x=door+side*1.5;
      ledge(x-.3,x+.3,0,2.72,silver,.34,pewter);
      for (let k=0;k<(api.light?2:3);k++) {
        const c=x-.3+(k+.5)*.6/(api.light?2:3);
        ledge(c-.07,c+.07,0,2.72,milk,.42,silver);
      }
      panel(x+side*.5-.09,x+side*.5+.09,.5,2.4,gold,.05);
    }
    ledge(door-2.35,door+2.35,2.72,3.04,milk,1.45,silver);
    panel(door-2.35,door+2.35,2.72,2.76,pewter,1.46);
  }
  const {panel,w}=face;
  panel(0,w,0,.26,pewter,.05);
  battens(face,.26,h-.5,holes,api.light);
  coping(face,datum,h,api);
}

/** The square windows in threes high on a wing, over the portico's canopy. */
export function hostClerestory(face,datum,h,api,groups) {
  for (const x of groups) for (const d of [-1.02,0,1.02]) {
    const hole={l:x+d-.34,r:x+d+.34,lo:h-1.42,hi:h-.72};
    face.panel(hole.l,hole.r,hole.lo,hole.hi,'#435966',.06);
    if (!api.light) face.panel(x+d-.02,x+d+.02,hole.lo,hole.hi,milk,.07);
    sill({ledge:face.ledge,panel:(a,b,c,e,t)=>face.panel(a,b,c,e,t,.075)},hole);
  }
  coping(face,datum,h,api);
}

/** The pale pier between two of the tower's gold faces: plain, with close ribs. */
export function hostPier({panel,ledge,w},lo,h,light) {
  panel(.3,w-.3,lo,h-.06,milk,.05);
  const n=light?3:6;
  for (let k=0;k<n;k++) {
    const x=.3+(w-.6)*(k+.5)/n;
    ledge(x-.05,x+.05,lo,h-.06,silver,.1,pewter);
  }
}

/** Stepped cheeks at each side of an entrance (View Book leaf 12). */
export function hostCheeks({ledge,w},light) {
  for (const side of [-1,1]) {
    const x=w/2+side*2.5;
    for (const [k,top] of (light?[4.5,3.95]:[4.6,4.2,3.8]).entries()) {
      ledge(x-.24,x+.24,0,top,k%2?silver:milk,.42+.4*k,pewter);
    }
  }
}
