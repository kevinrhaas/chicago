// SPDX-License-Identifier: GPL-3.0-or-later
// Intact on 1 July. The Official Directory (p. 197) supplies the five
// storeys and corner towers. The drawing reproduced by Chicagology guides
// the long upper arcade and concentric portal. See STOCK-YARDS.md.
const mix=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
const center=pts=>mix(mix(pts[0],pts[1],.5),mix(pts[3],pts[2],.5),.5);
const chalk='#fff4d8', reveal='#b7a68a', shade='#746451', glass='#414848', door='#795237';

export function drawColdStorage(record,datum,bottom,{ light,strip,vertex,slab,peak }) {
  const [house,stack]=record.parts;
  const y=h=>datum+h;
  const top=house.height_m;
  function walls(pts,lo,hi,tint) {
    pts.forEach((p,i)=>strip(p,pts[(i+1)%pts.length],y(lo),y(hi),tint));
  }
  function tower(plan,base,height,main) {
    const mid=center(plan);
    const ring=t=>plan.map(p=>mix(mid,p,t));
    const level=t=>base+(height-base)*t;
    const ledge=(scale,lo,hi,color)=>{
      const outline=ring(scale);
      walls(outline,level(lo),level(hi),color);
      slab(outline,y(level(hi)),color);
    };
    // Each shaft is enclosed and narrows at the two gallery levels.
    const stages=main?[[.94,0,.46,5],[.64,.46,.78,3]]:[[.88,0,.66,3]];
    for(const [size,lo,hi,count] of stages) {
      walls(ring(size),level(lo),level(hi),house.wall);
      ledge(size+.055,hi-.045,hi,main?chalk:reveal);
      const bottomBand=lo+(hi-lo)*.37;
      ledge(size+.03,bottomBand-.036,bottomBand,reveal);
      const rim=ring(size+.012);
      rim.forEach((p,i)=>{
        const q=rim[(i+1)%4];
        for(let j=0;j<count;j++) {
          strip(mix(p,q,(j+.24)/count),mix(p,q,(j+.76)/count),
            y(level(bottomBand+.02)),y(level(hi-.066)),glass);
        }
      });
    }
    const drum=main ? .78 : .66;
    const radius=main?2.05:1.65;
    const sides=light?8:16;
    const crown=Array.from({length:sides},(_,i)=>{
      const t=i*2*Math.PI/sides;
      return [mid[0]+radius*Math.cos(t),mid[1]+radius*Math.sin(t)];
    });
    walls(crown,level(drum),level(.9),reveal);
    const shoulder=crown.map(p=>mix(mid,p,.78));
    crown.forEach((p,i)=>{
      const j=(i+1)%crown.length;
      if(!light && i%2===0) strip(mix(mid,p,1.02),mix(mid,crown[j],1.02),
        y(level(drum+.018)),y(level(.88)),glass);
      strip(p,crown[j],y(level(.9)),y(level(.953)),stack.roof,shoulder[j],shoulder[i]);
    });
    peak(shoulder,y(level(.953)),mid,y(height),stack.roof);
  }
  slab(house.pts,y(top),house.roof);
  for(const [i,a] of house.pts.entries()) {
    const b=house.pts[(i+1)%4], far=house.pts[(i+3)%4];
    const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
    const width=Math.hypot(a[0]-far[0],a[1]-far[1]);
    const at=(x,z)=>mix(mix(a,b,x/length),mix(far,house.pts[(i+2)%4],x/length),z/width);
    const band=(l,r,lo,hi,depth,tint)=>strip(at(l,depth),at(r,depth),y(lo),y(hi),tint);
    const front=i===2; // Eastern approach
    const mid=length/2;
    band(0,length,bottom-datum,top,1.42,house.wall);
    band(0,length,top-.84,top,0,chalk);
    strip(at(length,0),at(0,0),y(top-.84),y(top-.84),reveal,at(0,1.42),at(length,1.42));
    band(0,length,top-4.6,top-4.15,.63,reveal);
    band(7,length-7,4.7,5.1,1.24,reveal);
    band(7,length-7,0,1.1,1.12,reveal);
    band(7,length-7,1.1,1.25,1.05,chalk);
    band(0,length,top-4.15,top-3.9,.46,chalk);
    for(const x of [0,length-7]) {
      band(x,x+7,bottom-datum,top-.84,.12,house.wall);
      band(x,x+7,4.7,5.1,.04,reveal);
      band(x,x+7,top-4.6,top-4.15,.035,reveal);
      band(x,x+7,0,1.1,.055,reveal);
      arch(x+3.5,2.05,0,4.6,.023,shade);
      band(x+2.64,x+4.36,0,4.33,0,door);
      for(const j of [2,3.5,5]) band(x+j-.18,x+j+.18,9,14.75,.035,shade);
      for(const j of [1.1,2.7,4.3,5.9]) band(x+j-.32,x+j+.32,top-3.5,top-1.55,.035,glass);
      // Return both shoulders into the recessed main elevation.
      if(x===0) strip(at(7,.12),at(7,1.42),bottom,y(top-.84),reveal);
      else strip(at(x,1.42),at(x,.12),bottom,y(top-.84),reveal);
    }
    const outline=[at(.28,.28),at(6.72,.28),at(6.72,6.72),at(.28,6.72)];
    tower(outline,top,top+12,false);

    // Round heads above an otherwise nearly blank insulated wall.
    function arch(x,width,sill,spring,z,tint) {
      const r=width/2;
      band(x-r,x+r,sill,spring,z,tint);
      const n=light?4:8;
      const point=t=>vertex(at(x+r*Math.cos(t),z),y(spring+r*Math.sin(t)),tint);
      for(let k=0;k<n;k++) {
        vertex(at(x,z),y(spring),tint);
        point(k*Math.PI/n); point((k+1)*Math.PI/n);
      }
    }
    const count=length>60?42:16;
    const spacing=(length-14)/count;
    for(let j=0;j<count;j++) {
      arch(7+(j+.5)*spacing,.74,top-3.45,top-2,1.31,glass);
    }
    for(const sign of [-1,1]) {
      const edge=front?14:0;
      const windows=length>60?3:2;
      for(let k=0;k<windows;k++) {
        const x=mid+sign*(edge+(mid-edge-7)*(k+.5)/windows);
        band(x-.86,x+.86,1.4,4.26,1.29,glass);
        if(!light) {
          band(x-.1,x+.1,1.4,4.26,1.2,chalk);
          band(x-.86,x+.86,2.98,3.13,1.15,chalk);
        }
      }
    }
    if(front) {
      for(const x of [-10.5,-6.5,6.5,10.5]) {
        arch(mid+x,3.9,.25,4.4,.95,reveal);
        arch(mid+x,3.1,.25,4.4,.84,glass);
        band(mid+x-1.55,mid+x+1.55,3.25,3.65,.71,chalk);
        band(mid+x-.11,mid+x+.11,.25,3.25,.68,reveal);
      }
      // Alternating courses turn back into the recess all the way to
      // the doors. The nested half cylinders enclose the soffit too.
      arch(mid,5.6,0,5.8,1.02,glass);
      const n=light?8:16;
      const point=(j,r,z,tint)=>{
        const t=j*Math.PI/n;
        vertex(at(mid+r*Math.cos(t),z),y(5.8+r*Math.sin(t)),tint);
      };
      for(let j=0;j<5;j++) {
        const r=5.3-j*.5, inner=r-.5, z=j*.2;
        const tint=j%2?reveal:chalk;
        for(const x of [mid-r,mid+inner]) band(x,x+.5,0,5.8,z,tint);
        strip(at(mid-inner,z),at(mid-inner,z+.2),y(0),y(5.8),shade);
        strip(at(mid+inner,z+.2),at(mid+inner,z),y(0),y(5.8),shade);
        for(let i=0;i<n;i++) {
          for(const [outer,depth,color] of [[r,z,tint],[inner,z+.2,shade]]) {
            point(i,outer,z,color); point(i+1,outer,z,color); point(i+1,inner,depth,color);
            point(i,outer,z,color); point(i+1,inner,depth,color); point(i,inner,depth,color);
          }
        }
      }
      band(mid-2.78,mid+2.78,0,5.6,.99,door);
      band(mid-.13,mid+.13,0,5.8,.93,shade);
      band(mid-2.8,mid+2.8,5.6,5.88,.93,reveal);
      strip(at(mid-2.8,0),at(mid+2.8,0),y(.06),y(.06),reveal,at(mid+2.8,1),at(mid-2.8,1));
    }
  }
  tower(stack.pts,stack.base_m,stack.height_m,true);
}
