// T-4602. Firestone's outside walls. Guide p. 104's drawing and View Book leaf 22:
// a blue hall with plain walls to the garden, a round-ended block at the north with
// ribbon windows over a coloured base and a railed terrace above them, and the
// entrance under a long thin canopy with its name standing on it. EXHIBIT-HALLS.md.
import { openWall, shopGlass, deepDoors } from './exhibit-halls-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const cream='#fff0cc', blue='#366184', seam='#2b4f6d', rust='#a44622', silver='#d4d6d2', ash='#a59f92';

function joints({panel,ledge,w},lo,hi,light,out=.2) {
  const n=Math.max(1,Math.round(w/2.44));
  for (let k=0;k<n;k++) panel(w*k/n-.03,w*k/n+.03,lo,hi,seam,.03);
  if (!light) panel(0,w,(lo+hi)/2-.025,(lo+hi)/2+.025,seam,.028);
  ledge(0,w,hi,hi+.31,cream,out,ash);
}

// The terrace over the ribbon windows: a thin slab, posts and two pipe rails. The
// overhang and rail heights are estimates.
function terrace(face,datum,y,api) {
  const {w,ledge,xy}=face, out=1.3;
  ledge(-.35,w+.35,y,y+.24,cream,out,ash);
  const n=Math.max(1,Math.round(w/(api.light?2.6:1.6)));
  for (const z of [.62,1.05]) for (const [d,flip] of [[out-.1,0],[out-.14,1]]) {
    const [a,b]=flip?[xy(w,d),xy(0,d)]:[xy(0,d),xy(w,d)];
    api.strip(a,b,datum+y+.24+z-.03,datum+y+.24+z+.03,silver);
  }
  for (let k=0;k<=n;k++) {
    const x=w*k/n;
    for (const [a,b] of [[-.03,.03],[.03,-.03]]) api.strip(xy(x+a,out-.12),xy(x+b,out-.12),datum+y+.24,datum+y+1.32,silver);
  }
}

// Dress one wall. part: 0 the long hall, 1 the round-ended block, 2 the sign block,
// 3 and up the garden's little stands. garden: the wall looks west over the fountain.
export function firestoneWall(face,{part,garden,entrance},datum,bottom,h,api) {
  const {w,panel,ledge}=face, {light}=api;
  if (part===1) {
    const top=3.3, holes=[];
    if (w>3) {
      const bays=Math.max(1,Math.round(w/3.4));
      for (let k=0;k<bays;k++) holes.push({l:w*k/bays+.22,r:w*(k+1)/bays-.22,lo:1.18,hi:2.86});
    }
    openWall(face,datum,bottom,top,holes,cream,api,{deep:.26});
    for (const hole of holes) shopGlass(face,hole,api,{deep:.26,pitch:.8,bar:cream});
    panel(0,w,.18,1.02,rust,.04);
    ledge(0,w,1.02,1.14,cream,.12,ash);
    terrace(face,datum,top,api);
    api.strip(face.xy(0),face.xy(w),datum+top,datum+h,blue);
    joints(face,top+.3,h-.31,light);
    return;
  }
  if (part>2) {
    const hole={l:.45,r:w-.45,lo:.9,hi:h-.75};
    openWall(face,datum,bottom,h,[hole],cream,api,{deep:.3});
    shopGlass(face,hole,api,{deep:.3});
    panel(.2,w-.2,.2,.72,rust,.04);
    ledge(0,w,h-.31,h,cream,.3,ash);
    return;
  }
  if (entrance) {
    // Four pairs of doors between slim posts, a dark lobby behind their glass.
    const c=w*.42, holes=[-4.05,-1.35,1.35,4.05].map(d=>({l:c+d-1.12,r:c+d+1.12,lo:.05,hi:2.95}));
    openWall(face,datum,bottom,h,holes,blue,api,{deep:.5,reveal:cream});
    for (const hole of holes) {
      deepDoors(face,hole,api,{deep:.5,leaf:'#3a2a26',pane:'#435966'});
      ledge(hole.l-.14,hole.l,0,3.05,cream,.12,ash);
      ledge(hole.r,hole.r+.14,0,3.05,cream,.12,ash);
    }
    joints(face,3.4,h-.31,light);
    ledge(c-6.4,c+6.4,3.05,3.3,cream,2.1,ash);
    panel(c-6.4,c+6.4,3.12,3.2,rust,2.11);
    const front={...face,xy:(x,out=0)=>face.xy(x,out+1.85)};
    signWriter(datum,api)(front,'ENTRANCE',c-3.55,3.34,.82,'#d8562f',{width:7.1,gap:.17,space:.31,radius:.09,depth:.14});
    return;
  }
  if (garden || w<3) {
    api.strip(face.xy(0),face.xy(w),bottom,datum+h,blue);
    panel(0,w,.18,.5,cream,.05);
    joints(face,.5,h-.31,light);
    return;
  }
  // Toward the promenades: show windows on the tire factory inside (Guide p. 104).
  const bays=Math.max(1,Math.round(w/3.45));
  const holes=Array.from({length:bays},(_,k)=>({l:w*k/bays+.24,r:w*(k+1)/bays-.24,lo:.5,hi:3.2}));
  openWall(face,datum,bottom,h,holes,blue,api,{deep:.32,reveal:cream});
  for (const hole of holes) {
    shopGlass(face,hole,api,{deep:.32,bar:cream});
    ledge(hole.r+.06,hole.r+.42,.12,3.4,cream,.14,ash);
  }
  panel(0,w,.12,.42,cream,.05);
  ledge(0,w,3.27,3.55,cream,.65,ash);
  // The sign block's coping stays behind the signboard that stands over it.
  joints(face,3.6,h-.31,light,part===2 ? .06 : .2);
}
