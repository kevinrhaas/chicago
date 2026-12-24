// SPDX-License-Identifier: GPL-3.0-or-later
// T-4564. Only the exterior of a stepped hotel range. At the distance of
// the balloon, a complete box for every course let hidden staff or cream
// faces show through the slate. Join courses at the exposed ledges only.
export function roofedRange(g,x,z,w,d,base,courses) {
  const ring=(y,width,depth)=>[[-1,1],[1,1],[1,-1],[-1,-1]]
    .map(([u,v])=>[x+u*width/2,y,z+v*depth/2]);
  function join(a,b,tint) {
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      // A belt confined to the side walls has no ledge on either end.
      const axis=i%2 ? 0 : 2;
      if(a[i][1]!==b[i][1] || a[i][axis]!==b[i][axis]) g.quad(a[i],a[j],b[j],b[i],tint);
    }
  }
  let last, prior;
  for(const [top,tint,extraW=0,extraD=0] of courses) {
    const lower=ring(base,w+extraW,d+extraD);
    if(last) join(last,lower,extraW || extraD ? tint : prior);
    else g.quad(lower[3],lower[2],lower[1],lower[0],tint);
    last=ring(top,w+extraW,d+extraD);
    join(lower,last,tint);
    base=top;
    prior=tint;
  }
  g.quad(...last,prior);
}
