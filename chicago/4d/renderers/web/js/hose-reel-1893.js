// SPDX-License-Identifier: GPL-3.0-or-later
// T-4716. Handy p. 198 describes automatic reels on the floors, galleries
// and roofs. The visible run ends at the inset's ceiling. HOSE-REEL.md
// records the limits of the photographs and the conjectural fitting.
export function drawHoseReels({vertex,xy,datum,light}, center, sill, back) {
  const iron='#483e34', paint='#833a2c', enamel='#aa5038', brass='#cc9953';
  const canvas='#d9bb87', shadow='#8f7048', bronze='#996531';
  // The reel faces diagonally out to the aisle. The feed is on the
  // gallery side of the railing, beyond the left edge of the engine.
  const co=Math.cos(.53), si=Math.sin(.53), n=light?12:24;
  const point=([x,y,z],c)=>vertex(xy(center-3.66+x*co-z*si,back+4.24+x*si+z*co),datum+sill+y,c);
  function face(a,b,c,d,color) {
    point(a,color);point(b,color);point(c,color);
    if(d){point(a,color);point(c,color);point(d,color);}
  }
  // Turn a profile about the vertical pipe or the horizontal spindle.
  function turn(x,y,z,vertical,sides,profile) {
    let last,previousRadius;
    for(const [axis,r,tint] of profile) {
      const row=[];
      for(let i=0;i<sides;i++) {
        const a=2*Math.PI*i/sides, u=r*Math.cos(a), v=r*Math.sin(a);
        row.push(vertical?[x+u,y+axis,z+v]:[x+u,y+v,z+axis]);
      }
      if(last) for(let i=0;i<sides;i++) {
        const j=(i+1)%sides;
        if(vertical) face(last[i],last[j],row[j],row[i],tint);
        else face(last[i],row[i],row[j],previousRadius?last[j]:null,tint);
      }
      last=row;previousRadius=r;
    }
  }
  const tube=(x,y,z,profile)=>turn(x,y,z,true,light?6:10,profile);
  tube(-.44,0,.18,[[0,.061],[10,.061,paint]]);
  for(const floor of [0,5.12]) {
    const h=floor+1.39;
    tube(-.44,floor,.18,[[0,.135],[.05,.135,iron],[.095,.08,iron],[.16,.08,bronze],[.16,.061,brass]]);
    tube(-.44,h,.18,[[-.11,.061],[-.11,.085,brass],[.11,.085,bronze],[.11,.061,brass]]);
    // Water enters at the back of the hub.
    for(let i=0;i<6;i++) {
      const at=(x,j)=>[x,h+.044*Math.cos(j*Math.PI/3),.18+.044*Math.sin(j*Math.PI/3)];
      face(at(-.44,i),at(-.44,i+1),at(0,i+1),at(0,i),bronze);
    }
    const spool=profile=>turn(0,h,0,false,n,profile);
    spool([[-.139,0],[-.139,.05,brass],[-.083,.05,bronze],[-.083,.082,brass],[.219,.082,iron]]);
    // The ridges are the edges of successive wraps of collapsed hose.
    const turns=[[-.042,.078]];
    for(let i=1;i<=6;i++) {
      const r=.078+i*.037;
      turns.push([-.042,r-.009,canvas],[-.033,r,shadow]);
      if(i!==6) turns.push([-.042,r,shadow]);
    }
    turns.push([.077,.30,canvas],[.077,.082,shadow]);
    spool(turns);
    spool([[-.08,.314],[-.08,.346,enamel],[.10,.346,paint],[.10,.314,iron],[-.08,.314,paint]]);
    const at=(a,r,w)=>[r*Math.cos(a)-w*Math.sin(a),h+r*Math.sin(a)+w*Math.cos(a),-.068];
    for(let k=0;k<6;k++) {
      const a=k*Math.PI/3;
      face(at(a,.049,-.014),at(a,.325,-.012),at(a,.325,.012),at(a,.049,.014),enamel);
    }
    // Downward hose tail, coupling and tapered brass branch pipe.
    tube(.292,h,0,[[-.76,.014],[-.73,.02,brass],[-.49,.036,brass],[-.48,.046,bronze],
      [-.40,.046,brass],[-.39,.032,bronze],[0,.032,canvas]]);
    if(!light) {
      tube(.292,h,0,[[-.46,.049],[-.44,.049,bronze]]);
      tube(-.44,floor+3,.18,[[0,.073],[.085,.073,iron]]);
    }
  }
}
