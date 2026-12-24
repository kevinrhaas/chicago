// T-4602. The foot of the Havoline Thermometer, to Guide p. 103: a dark glazed ground
// floor between slim posts, a deep lit signboard on three sides reading HAVOLINE /
// WAXFREE / MOTOR OIL, stepped shoulders on the blind sides of the shaft, and the ridge
// of the shaft coming down past the sign to the ground. The photograph is taken at
// night; the colours, the door places and every size are estimates. EXHIBIT-HALLS.md.
import { openWall, shopGlass, deepDoors } from './exhibit-halls-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const ivory='#fff8e6', ash='#cac6b9', bronze='#605243', red='#af4034', cream='#f8dfad';
const mid=([a,b])=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const edges=pts=>pts.map((p,i)=>[p,pts[(i+1)%pts.length]]);

export function havolineBase([base,tower],frame,datum,bottom,api) {
  const {light,strip,slab}=api, top=base.height_m, head=2.52;
  const area=base.pts.reduce((s,p,i)=>{
    const q=base.pts[(i+1)%base.pts.length]; return s+p[0]*q[1]-q[0]*p[1];
  },0);
  const plan=area>0 ? base.pts : base.pts.slice().reverse();
  // The shaft's even sides carry the scales (drawHavoline).
  const scales=edges(tower.pts).filter((_,j)=>j%2===0).map(mid);
  const ridges=edges(tower.pts).filter((_,j)=>j%2).map(mid);
  const reach=(set,m)=>Math.min(...set.map(p=>Math.hypot(p[0]-m[0],p[1]-m[1])));
  const word=signWriter(datum,api);
  slab(plan,datum+top,base.roof);
  for (const [a,b] of edges(plan)) {
    const face=frame(a,b), {w,panel,ledge,xy}=face, c=w/2;
    const signed=reach(scales,mid([a,b]))<reach(ridges,mid([a,b]));
    const n=5, holes=Array.from({length:n},(_,k)=>({l:w*k/n+.11,r:w*(k+1)/n-.11,lo:signed&&k===2?.05:.42,hi:head-.1}));
    openWall(face,datum,bottom,head,holes,cream,api,{deep:.55,reveal:'#8d7d62'});
    holes.forEach((hole,k)=>{
      if (signed&&k===2) deepDoors(face,hole,api,{deep:.55,leaf:'#3a2f28',pane:'#435966'});
      else shopGlass(face,hole,api,{deep:.55,pitch:.9});
    });
    for (const [u,v] of signed ? [[0,holes[2].l],[holes[2].r,w]] : [[0,w]]) panel(u,v,.06,.34,red,.03);
    // The signboard, mitred at the six corners so its faces meet.
    const out=.62, t=out*Math.tan(Math.PI/6), l=xy(-t,out), r=xy(w+t,out);
    strip(l,r,datum+head,datum+top,ivory);
    strip(xy(0),xy(w),datum+head,datum+head,'#7d7566',r,l);
    slab([l,r,xy(w),xy(0)],datum+top,ash);
    const board=frame(l,r);
    for (const [y,k] of [[head,.09],[top-.09,.09]]) board.panel(0,board.w,y,y+k,red,.02);
    if (signed) {
      const front={...board,xy:(x,d=0)=>board.xy(x,d+.03)}, m=board.w/2;
      const style=(width,extra)=>({width,gap:.17,space:.31,radius:.085,depth:.09,...extra});
      word(front,'HAVOLINE',m-3.35,3.86,.76,bronze,style(6.7));
      word(front,'WAXFREE',m-1.25,3.45,.27,red,style(2.5,{radius:.09,
        glyphs:{X:[[[.06,0],[.84,1]],[[.06,1],[.84,0]]]}}));
      word(front,'MOTOR OIL',m-3.35,2.72,.6,bronze,style(6.7));
      continue;
    }
    // The ridge: a stepped pier in front of the board, tied back to the shaft.
    ledge(c-.78,c+.78,0,5.5,ivory,.9,ash);
    ledge(c-.46,c+.46,0,6.3,ivory,1.12,ash);
    ledge(c-.13,c+.13,.02,6.3,red,1.19,red);
    if (!light) for (const u of [-.62,.62]) ledge(c+u-.05,c+u+.05,.02,5.5,ash,.96);
  }
  // edges() walks the shaft clockwise; its walls are drawn the other way about.
  edges(tower.pts).forEach(([b,a],j)=>{
    const {w,ledge}=frame(a,b), c=w/2;
    if (j%2===0) {
      // Two thin shades over the foot of the scale.
      for (const y of [top+.25,top+.72]) ledge(.1,w-.1,y,y+.12,ivory,.75,bronze);
      return;
    }
    ledge(-.5,w+.5,top,top+2.5,ivory,1.35,ash);
    ledge(-.2,w+.2,top+2.5,top+3.15,ivory,.95,ash);
    ledge(c-.46,c+.46,top,top+3.9,ivory,1.75,ash);
    ledge(c-.13,c+.13,top,top+3.9,red,1.82,red);
  });
}
