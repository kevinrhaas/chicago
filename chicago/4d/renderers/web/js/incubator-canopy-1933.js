// SPDX-License-Identifier: GPL-3.0-or-later
// T-4497. The two views show a break in the lip, eleven pale scallops
// and a fine stay at either side. The projection, fittings and the
// underside hidden in shadow are reconstructed in units of facade width.
export function drawIncubatorCanopy(datum,api,frame,width,y) {
  const {vertex,light}=api;
  const cream='#f9eee0', copper='#bf9952', fascia='#ead9cc', steel='#4c5657';
  const bulb='#faedcf', back='#8c7865', soffit='#aa9583';
  const spring=.037, pitch=1.01/11;
  // Local coordinates are right, up from the soffit, out from the wall.
  const v=([x,h,d],paint)=>vertex(frame.xy(width*x,width*d),datum+y+width*h,paint);
  function tri(a,b,c,paint) { v(a,paint); v(b,paint); v(c,paint); }
  function quad(a,b,c,d,paint) { tri(a,b,c,paint); tri(a,c,d,paint); }
  const lip=(i,h,offset=0)=>[-.05+i*pitch,h,.24-.068*Math.abs(i-5)/(i<5?5:6)+offset];
  for(const [i,j] of [[0,5],[5,11]]) {
    const a=lip(i,0), b=lip(j,0), c=[b[0],0,0], d=[a[0],0,0];
    const A=lip(i,spring), B=lip(j,spring), C=[b[0],spring,0], D=[a[0],spring,0];
    quad(a,d,c,b,soffit);
    quad(A,B,C,D,back);
    quad(d,D,C,c,back);
    if(!i) quad(d,a,A,D,fascia);
    if(j===11) quad(b,c,C,B,fascia);
    quad(a,b,lip(j,.006),lip(i,.006),copper);
    quad(lip(i,.006),lip(j,.006),B,A,cream);
  }

  // Each crown is a shallow, solid segment, its ends flush with the
  // spring line. The curved top edge catches light above the face.
  const steps=light?4:8;
  for(let i=0;i<11;i++) {
    const edge=(k,d)=>lip(i+.5+.47*Math.cos(Math.PI*k/steps),
      spring+.03*Math.sin(Math.PI*k/steps),d);
    let a=edge(0,0), b=edge(0,-.008);
    const p=a, q=b;
    for(let k=1;k<=steps;k++) {
      const c=edge(k,0), d=edge(k,-.008);
      if(k>1) { tri(p,a,c,cream); tri(q,d,b,fascia); }
      quad(a,b,d,c,fascia);
      a=c; b=d;
    }
    // Dark collars and projecting milk glass on the plaza side.
    const centre=i+.5;
    const ring=(k,r,d)=>lip(centre+r*Math.cos(2*Math.PI*k/steps)/pitch,
      .044+r*Math.sin(2*Math.PI*k/steps),d);
    for(let k=0;k<steps;k++) {
      const u=ring(k,.006,light?0:.003), w=ring(k+1,.006,light?0:.003);
      if(!light) quad(ring(k,.009,0),ring(k+1,.009,0),w,u,copper);
      tri(u,w,lip(centre,.044,.008),bulb);
    }
    if(!light) {
      const [x,,depth]=lip(centre,0);
      const d=depth-.026;
      // Return seams and recessed light strips beneath the awning.
      quad([x-.002,-.001,0],[x+.002,-.001,0],[x+.002,-.001,d],[x-.002,-.001,d],back);
      quad([x-.031,-.001,d],[x+.031,-.001,d],[x+.031,-.001,d+.009],[x-.031,-.001,d+.009],bulb);
    }
  }

  // Slender, square-section stays. Keep them to either side of the text.
  for(const right of [false,true]) {
    const start=lip(right ? 10.83 : .17,spring,-.017);
    const end=[right ? .948 : .014,.227,0];
    const r=.002;
    function corners([x,h,d]) {
      return [[x-r,h-r,d-r],[x-r,h+r,d+r],[x+r,h+r,d+r],[x+r,h-r,d-r]];
    }
    const lo=corners(start), hi=corners(end);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(lo[i],lo[j],hi[j],hi[i],steel);
    }
    if(!light) frame.ledge((end[0]-.01)*width,(end[0]+.01)*width,
      y+.217*width,y+.237*width,steel,.005*width);
  }
}
