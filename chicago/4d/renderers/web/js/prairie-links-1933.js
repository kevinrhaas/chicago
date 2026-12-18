import {houseFrame} from './prairie-frame-1933.js';
import {bearingToYaw} from './angles.js';

// The inner edge of the sidewalk is 1.90 m from the road in context.js.
// Project each end separately, since the two surveys aren't quite parallel.
export function approach1933(row,streets) {
  if (!row.walk || !streets) return null;
  const [u,v,V]=row.walk;
  const angle=bearingToYaw(row.rotation_deg), c=Math.cos(angle), s=Math.sin(angle);
  const gate=y=>[row.e+u*c-y*s,row.n+u*s+y*c];
  const a=gate(v), d=gate(V), edge=streets.width_m/2+1.9;
  let best=null;
  for(const [x,y,X,Y,id] of streets.rows) {
    if(!id.startsWith('prairie_grid_'))continue;
    const len=Math.hypot(X-x,Y-y);
    if(!len)continue;
    const tx=(X-x)/len,ty=(Y-y)/len;
    // Always follow the house axis. The nearest road to Kimball is 18th.
    const dot=c*ty-s*tx;
    if(Math.abs(dot)<.98)continue;
    function mouth([e,n]){
      const run=((x-e)*ty-(y-n)*tx)/dot-edge/Math.abs(dot);
      const E=e+c*run,N=n+s*run,t=(E-x)*tx+(N-y)*ty;
      return run>.1&&run<6&&t>=0&&t<=len ? [E,N] : null;
    }
    const b=mouth(a),p=mouth(d);
    if(!b||!p)continue;
    const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
    if(!best||length<best.length)best={pts:[a,b,p,d],length,id};
  }
  return best;
}

const slab=[0xbab1a1,0xb7af9f,0xc2b9a8,0xbdb5a5];
const joint=0x796f62, cheek=0x908477;
// The two stoops in keith-1933.js share one 1886 building frame.
// Both private paths end at u=39.449 m. Wheeler stands south of Keith.
export function keithApproaches(){
  const {e,n,theta}=houseFrame('keith_house_1808_prairie',()=>0);
  return [
    {id:'keith_1808',walk:[39.449,4.95,6.75,.06]},
    {id:'wheeler_1812',walk:[39.449,-4.37,-2.61,.044]}
  ].map(row=>({...row,e,n,rotation_deg:-theta*180/Math.PI,pts:[[e,n]]}));
}

export function paveLinks(doc,ground,quad){
  const streets=doc.batches.find(b=>b.id==='streets');
  const adopted=(doc.reused_structures??[]).filter(row=>doc.reused_structure_ids?.includes(row.id));
  for(const row of [...adopted,...keithApproaches()]){
    const link=approach1933(row,streets);
    if(!link)continue;
    const {pts:[a,b,c,d],length}=link;
    const grade=Math.min(...row.pts.map(([e,n])=>ground(e,n)))+row.walk[3];
    const at=([x,y],[X,Y],t)=>{
      const e=x+t*(X-x),n=y+t*(Y-y);
      return [e,grade+t*(ground(X,Y)+.029-grade),-n];
    };
    const foot=([x,,z])=>[x,ground(x,-z)-.02,z];
    const count=Math.max(1,Math.round(length/.93));
    const phase=Math.abs(Math.round(row.n));
    let l=at(a,b,0),r=at(d,c,0);
    for(let i=1;i<=count;i++){
      const t=i/count;
      const L=at(a,b,t), R=at(d,c,t);
      const seam=i===count?t:t-.014/length;
      const u=at(a,b,seam),v=at(d,c,seam);
      quad(l,u,v,r,slab[(phase+i)%slab.length]);
      if(i<count)quad(u,L,R,v,joint);
      quad(foot(l),foot(L),L,l,cheek);
      quad(foot(R),foot(r),r,R,cheek);
      l=L;r=R;
    }
  }
}
