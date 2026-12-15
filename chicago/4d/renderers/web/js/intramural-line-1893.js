// SPDX-License-Identifier: GPL-3.0-or-later
// Union News plan controls in image pixels. Interpolate the turns inside
// the measured corridor. Elevations are inferred at the Annex crossing.
export const plan=[[4056,1365],[4047,1313],[3995,1215],[3960,1134],[3927,990],[3896,736],[3890,616],[3864,541],[3754,407],[3735,364],[3703,340],[3640,324],[3305,304],[3167,305],[3120,335],[3096,353],[3085,384],[3060,949],[3057,1370],[3069,2296],[3077,2410],[3084,2442],[3135,2493],[3234,2593],[3271,2634],[3381,2910],[3428,2974],[3484,3027],[3603,3302],[3602,3375],[3560,3430],[3536,3473],[3550,3516],[3630,3699],[3659,3721],[3766,3751],[4053,3635],[4188,3578],[4300,3524],[4428,3478],[4498,3460],[4534,3450],[4580,3456],[4876,3693],[5115,3835],[5175,3863],[5319,3863],[5366,3847],[5396,3810],[5413,3762],[5365,3698],[5295,3619],[5180,3483],[5012,3290],[4989,3264]];

const north=[[4056,1451],[4056,1484],[4033,1513],[4008,1524],[3980,1516],[3960,1496],[3958,1469],[3965,1442],[3980,1429],[4016,1411],[4041,1392]];
const south=[[4987,3239],[4986,3209],[4975,3186],[4954,3171],[4931,3166],[4908,3174],[4891,3192],[4884,3211],[4882,3231],[4890,3252],[4906,3268],[4927,3276],[4957,3275],[4977,3272]];
function project([x,y]) {
 return [.59557662*x+.002556435*y+2367.993265388,.004080047*x-.59077024*y-10230.39997982];
}
export function route(base=0) {
 return alignment(plan.map(project),base);
}
export function loops({at,length}) {
 return [0,length].map(s=>{
  const {e,n,x,z,y}=at(s), side=s===0 ? -1:1;
  // Begin and end on the two track centres and leave a short tangent
  // before diverging. These are continuous balloon loops.
  const throat=(sign,d)=>[e+sign*1.83*z+side*d*x,n+sign*1.83*x-side*d*z];
  return alignment([throat(-1,0),throat(-1,4),...(s===0?north:south).map(project),
    throat(1,4),throat(1,0)],y-6.7);
 });
}
function alignment(points,base) {
 const blend=([a,b],[c,d],t)=>[a+(c-a)*t,b+(d-b)*t];
 const dist=([a,b],[c,d])=>Math.hypot(c-a,d-b);
 const path=[points[0]];
 for(let i=1;i<points.length-1;i++){
  const p=points[i],b=points[i-1],a=points[i+1];
  const trim=Math.min(25,dist(b,p)*.48,dist(p,a)*.48);
  const left=blend(p,b,trim/dist(b,p)),right=blend(p,a,trim/dist(a,p));
  for(let j=0;j<=6;j++) {
   const t=j/6;
   path.push(blend(blend(left,p,t),blend(p,right,t),t));
  }
 }
 path.push(points.at(-1));
 let length=0;
 const segments=[];
 for (const [i,p] of path.entries()) {
  if (!i) continue;
  const q=path[i-1], d=dist(q,p), x=(p[0]-q[0])/d,z=(q[1]-p[1])/d;
  segments.push({s:length,x,z,e:q[0],n:q[1],d});
  length+=d;
 }
 function at(s){
  const q=segments.find(t=>t.s+t.d>s)??segments.at(-1);
  const {x,z}=q,e=q.e+(s-q.s)*x,n=q.n-(s-q.s)*z;
  const ramp=(a,b,c,d)=>Math.max(0,Math.min(1,(s-a)/(b-a),(d-s)/(d-c)));
  const y=base+6.7+3.3*ramp(735,850,992,1107)+8.1*ramp(2185,2375,2870,3175);
  return {e,n,y,x,z};
 }
 return {at,length,segments};
}
