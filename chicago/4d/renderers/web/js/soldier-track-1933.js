// SPDX-License-Identifier: GPL-3.0-or-later
// No event dressing or modern football paint. Register the cinder oval to
// the tangent points of the horseshoe. A nominal quarter-mile lap and the
// width of the rolled apron are estimates, not a surveyed competition layout.
export function drawTrack(inside, {lid,wall,vertex}) {
  const mid = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2];
  const south = mid(inside[1],inside.at(-2)), north = mid(inside[0],inside.at(-1));
  const length = Math.hypot(north[0]-south[0],north[1]-south[1]);
  const e=(north[0]-south[0])/length, n=(north[1]-south[1])/length;
  const at=(x,y)=>[south[0]+n*x+e*(y+2),south[1]-e*x+n*(y+2)];
  const radius=32.6, straight=(402.336-2*Math.PI*radius)/2;
  const turf=[0x687c43,0x63783e,0x687b40,0x63773d];
  const dirt=[0x956545,0x996946,0x9e6d4a,0x9a6848,0x9f6e4c,0x986947];
  // Build the track and grass edge to edge so their contact is stable from the air.
  const grade=.045;
  const bands=[[radius,.13,0xc4bba0],[radius+.13,.24,0x81563d]];
  let r=radius+.37;
  for(const color of dirt) { bands.push([r,1.16,color]); r+=1.16; }
  bands.push([r,.25,0x8c6044],[r+.25,.12,0xc4bba0],[r+.37,1.25,0xbb986e]);
  function stretch(a,b) {
    for(const [inner,width,tint] of bands) {
      const outside=inner+width;
      lid(a(inner),a(outside),b(outside),b(inner),grade,tint);
    }
    wall(a(r+1.62),b(r+1.62),-.05,grade,0x866641);
  }
  for (const sign of [1,-1]) {
    const y=sign>0?straight:0;
    const arc=(i,r)=>at(sign*r*Math.cos(Math.PI*i/64),y+sign*r*Math.sin(Math.PI*i/64));
    stretch(r=>at(sign*r,straight-y),r=>arc(0,r));
    for(let i=0;i<64;i++)stretch(r=>arc(i,r),r=>arc(i+1,r));
    // The transverse mowing passes end at the same vertices as the track.
    for(let i=0;i<32;i++){
      const p=k=>arc(k,radius);
      if(i===31) {
        for(const k of [31,32,33]) vertex(p(k),grade,turf[i%4]);
      } else lid(p(i),p(i+1),p(63-i),p(64-i),grade,turf[i%4]);
    }
  }
  for(let i=0;i<32;i++){
    const p=(s,k)=>at(s*radius,k*straight/32);
    lid(p(-1,i),p(1,i),p(1,i+1),p(-1,i+1),grade,turf[i%4]);
  }
}
