// SPDX-License-Identifier: GPL-3.0-or-later
// Use the same registered control points as the transit overlay.
export function route(survey,base=0) {
 return alignment(survey.main,base);
}
export function loops({at,length},survey) {
 return [0,length].map(s=>{
  const {e,n,x,z,y}=at(s), side=s===0 ? -1:1;
  // Begin and end on the two track centres and leave a short tangent
  // before diverging. These are continuous balloon loops.
  const throat=(sign,d)=>[e+sign*1.83*z+side*d*x,n+sign*1.83*x-side*d*z];
  return alignment([throat(-1,0),throat(-1,4),...(s===0?survey.north_loop:survey.south_loop),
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
