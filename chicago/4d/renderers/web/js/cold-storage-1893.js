// SPDX-License-Identifier: GPL-3.0-or-later
// Intact on 1 July. The Official Directory (p. 197) supplies the five
// storeys and corner towers. The drawing reproduced by Chicagology guides
// the concentric portal. The July 10 photographs resolve the standing
// end wall and corner lanterns. See COLD-STORAGE-VIEWS.md.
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
      for(let j=0;j<4;j++){
        for(const p of [mid,outline[(j+1)%4],outline[j]])vertex(p,y(level(lo)),reveal);
      }
    };
    // The lower gallery has three dark bays on each corner tower.
    // The main tower rises through two square stages.
    const stages=main?[[.94,0,.46,5],[.64,.46,.78,3]]:[[.84,0,.61,3]];
    for(const [size,lo,hi,count] of stages) {
      const sill=lo+(hi-lo)*(main ? .37 : .29), head=hi-(hi-lo)*.27;
      walls(ring(size),level(lo),level(hi),house.wall);
      ledge(size+.063,sill-.027,sill,reveal);
      ledge(size+.077,head,head+.026,chalk);
      ledge(size+.08,hi-.05,hi,main?chalk:reveal);
      const rim=ring(size+.012), outside=ring(size+.06);
      const interval=t=>Math.max(0,Math.min(1,t/count));
      rim.forEach((p,i)=>{
        const q=rim[(i+1)%4];
        for(let j=0;j<count;j++) {
          strip(mix(p,q,(j+.12)/count),mix(p,q,(j+.88)/count),
            y(level(sill)),y(level(head)),glass);
        }
        for(let j=0;j<=count;j++) {
          const left=interval(j-.107),right=interval(j+.107);
          const a=mix(outside[i],outside[(i+1)%4],left);
          const b=mix(outside[i],outside[(i+1)%4],right);
          const low=y(level(sill)), high=y(level(head));
          strip(a,b,low,high,chalk);
          if(!light) {
            strip(mix(p,q,left),a,low,high,reveal);
            strip(b,mix(p,q,right),low,high,reveal);
          }
        }
      });
    }
    if(!main) {
      // A low open curb with small uprights above the square cornice.
      const rail=ring(.71), levelY=t=>y(level(t));
      for(const [j,a] of rail.entries()) {
        const b=rail[(j+1)%4];
        strip(a,b,levelY(.649),levelY(.66),chalk);
        strip(b,a,levelY(.649),levelY(.66),chalk);
        for(let i=0;i<=4;i++){
          const p=mix(a,b,Math.max(i/4-.021,0)),q=mix(a,b,Math.min(i/4+.021,1));
          strip(p,q,levelY(.61),levelY(.649),reveal);
          strip(q,p,levelY(.61),levelY(.649),reveal);
        }
      }
    }
    // Sky is visible between the columns below each corner cupola.
    // Preserve a solid core around the central stack.
    const sides=light?8:16, radius=main?2.05:1.82;
    const circle=(at,r,n=sides)=>Array.from({length:n},(_,i)=>{
      const t=i*2*Math.PI/n;
      return [at[0]+r*Math.cos(t),at[1]+r*Math.sin(t)];
    });
    const drum=main ? .78 : .61;
    const plinth=circle(mid,radius*1.13);
    walls(plinth,level(drum),level(drum+.03),reveal);
    slab(plinth,y(level(drum+.03)),chalk);
    if(main) walls(circle(mid,radius*.78),level(drum+.03),level(.846),glass);
    for(const p of circle(mid,radius*.89,8)) {
      walls(circle(p,.154,light?4:6),level(drum+.03),level(.846),house.wall);
      if(!light) walls(circle(p,.205,6),level(.82),level(.846),chalk);
    }
    const lip=circle(mid,radius*1.16);
    walls(lip,level(.846),level(.868),chalk);
    // The shallow dome swells just beyond its springing and curls in
    // towards the apex. Close the soffit for views from the street.
    for(let j=0;j<sides;j++) {
      for(const p of [mid,lip[(j+1)%sides],lip[j]])vertex(p,y(level(.846)),shade);
    }
    let prev=lip, baseH=.868;
    const courses=light?[[.91,1.03],[.97,.62]]:[[.885,1.06],[.91,1.03],[.954,.75],[.98,.47]];
    for(const [h,r] of courses) {
      const next=circle(mid,r*radius);
      for(let j=0;j<sides;j++){
        const k=(j+1)%sides;
        strip(prev[j],prev[k],y(level(baseH)),y(level(h)),house.wall,next[k],next[j]);
      }
      baseH=h;
      prev=next;
    }
    peak(prev,y(level(baseH)),mid,y(height),house.wall);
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
    const soffit=(l,r,h,z,back,tint)=>{
      strip(at(r,z),at(l,z),y(h),y(h),tint,at(l,back),at(r,back));
    };
    soffit(0,length,top-.84,0,1.42,reveal);
    band(7,length-7,top-4.6,top-4.15,.63,reveal);
    soffit(7,length-7,top-4.6,.63,1.42,shade);
    soffit(7,length-7,4.7,1.24,1.42,reveal);
    band(7,length-7,4.7,5.1,1.24,reveal);
    band(7,length-7,0,1.1,1.12,reveal);
    band(7,length-7,1.1,1.25,1.05,chalk);
    band(7,length-7,top-4.15,top-3.88,.46,chalk);
    soffit(7,length-7,top-4.15,.46,.63,reveal);
    slab([at(7,.46),at(length-7,.46),at(length-7,1.42),at(7,1.42)],y(top-3.88),chalk);
    // Horizontal joints below the stringcourse are legible to either
    // side of the end doors in the short-wall photograph.
    const joints=[2,2.9,3.8];
    for(const h of joints) band(7,length-7,h-.024,h+.024,1.395,'#cec1a9');
    for(const x of [0,length-7]) {
      const cornerBand=(lo,hi,z,tint)=>{
        band(x===0?z:x,x===0?7:length-z,lo,hi,z,tint);
      };
      const u=x+3.5;
      const sill=top-4.15, spring=top-2.58, crown=spring+.43;
      cornerBand(bottom-datum,sill,.12,house.wall);
      cornerBand(crown,top-.84,.12,house.wall);
      for(const h of joints) cornerBand(h-.024,h+.024,.089,'#cec1a9');
      cornerBand(4.7,5.1,.04,reveal);
      cornerBand(top-4.6,top-4.15,.035,reveal);
      cornerBand(0,1.1,.055,reveal);
      // The drawing's vertical slits are absent from both July views.
      // The end door is rectangular with an oval grille above it.
      band(u-1.18,u+1.18,0,3.98,.029,reveal);
      band(u-.99,u+.99,0,3.81,.021,door);
      band(u-.067,u+.067,0,3.81,.009,shade);
      if(!light) {
        for(const sign of [-1,1]){
          const middle=u+sign*.52;
          band(middle-.34,middle+.34,1.43,3.53,.01,glass);
        }
      }
      const oval=(z,r,tint)=>{
        const n=light?8:16;
        for(let j=0;j<n;j++){
          vertex(at(u,z),y(6.16),tint);
          for(const k of [j,j+1]){
            const t=k*2*Math.PI/n;
            vertex(at(u+r*Math.cos(t),z),y(6.16+r*.79*Math.sin(t)),tint);
          }
        }
      };
      oval(.074,1.06,reveal);
      oval(.05,.78,glass);
      // The end view shows a dark grid in the oval. Clip the
      // estimated diagonal bars to chords of the inner ellipse.
      const bars=light?1:2;
      for(const s of [-1,1]) {
        const z=s<0?.026:.041;
        for(let j=-bars;j<=bars;j++) {
          const offset=j/(bars+.67), half=Math.sqrt(1-offset*offset);
          const dx=.78*Math.SQRT1_2, dy=.79*dx;
          const left=u+dx*(offset-half),right=u+dx*(offset+half);
          const lo=6.16-dy*(half+offset),hi=6.16+dy*(half-offset);
          const a=s<0?right:left, b=s<0?left:right;
          strip(at(a-.024,z),at(a+.024,z),y(lo),y(hi),reveal,at(b+.024,z),at(b-.024,z));
        }
      }
      // The closer July photograph shows a projecting hood across
      // the three dark lights, with a pale blind arch at each end.
      const pitch=1.26, radius=crown-spring;
      const l=u-1.5*pitch,r=u+1.5*pitch;
      band(x===0?.12:x,l,sill,crown,.12,house.wall);
      band(r,x===0?7:length-.12,sill,crown,.12,house.wall);
      for(const sign of [-1,1]) {
        arch(u+sign*2*pitch,.74,sill+.07,spring,.065,reveal);
      }
      band(l,r,sill,crown,.34,glass);
      for(const m of [u-pitch,u,u+pitch]){
        for(const sign of [-1,1]){
          const edge=m+sign*radius,end=m+sign*pitch/2;
          band(Math.min(end,edge),Math.max(end,edge),sill,crown,.12,house.wall);
          const p=at(edge,.12),q=at(edge,.34);
          strip(sign<0?p:q,sign<0?q:p,y(sill),y(spring),reveal);
        }
        const n=light?4:6;
        const arc=(j,z)=>[at(m+radius*Math.cos(j*Math.PI/n),z),
          y(spring+radius*Math.sin(j*Math.PI/n))];
        for(let j=0;j<n;j++) {
          const p=arc(j,.12),q=arc(j+1,.12),v=arc(j+1,.34),w=arc(j,.34);
          for(const a of [p,q,v,p,v,w])vertex(...a,reveal);
          vertex(...q,house.wall); vertex(...p,house.wall);
          vertex(at(m+(j<n/2?radius:-radius),.12),y(crown),house.wall);
        }
      }
      for(let j=0;j<=3;j++){
        const m=l+j*pitch;
        band(m-.16,m+.16,sill,spring-.13,.059,chalk);
        band(m-.21,m+.21,spring-.13,spring,.027,reveal);
        if(!light) {
          strip(at(m-.16,.12),at(m-.16,.059),y(sill),y(spring-.13),reveal);
          strip(at(m+.16,.059),at(m+.16,.12),y(sill),y(spring-.13),reveal);
        }
      }
      band(l-.28,r+.28,crown,crown+.14,.012,chalk);
      soffit(l-.28,r+.28,crown,.012,.12,shade);
      // The shallow rise in the centre is visible head-on. Its
      // projection and the returns of the cap are reconstructed.
      vertex(at(l,.052),y(crown+.14),reveal);
      vertex(at(r,.052),y(crown+.14),reveal);
      vertex(at(u,.052),y(crown+.57),reveal);
      if(!light) {
        const low=y(crown+.14),high=y(crown+.57);
        const a=l-.28,b=r+.28;
        strip(at(a,.12),at(a,.012),y(crown),low,reveal);
        strip(at(b,.012),at(b,.12),y(crown),low,reveal);
        slab([at(a,.012),at(b,.012),at(b,.12),at(a,.12)],low,chalk);
        const left=at(a,.026),right=at(b,.026),apex=at(u,.026);
        for(const [p,h,q,k] of [[left,low,apex,high],[apex,high,right,low]]) {
          vertex(p,h,chalk); vertex(q,k,chalk); vertex(q,k+.083,chalk);
          vertex(p,h,chalk); vertex(q,k+.083,chalk); vertex(p,h+.083,chalk);
        }
      }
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
    // Twenty round heads between the projecting ends on the short
    // elevation. Pull the piers forward and turn the arch into the reveal.
    const long=length>60, count=long?42:20;
    const spacing=(length-14)/count;
    const sill=top-3.88, spring=top-2.44, radius=spacing*.22;
    band(7,length-7,spring+radius,top-.84,.8,house.wall);
    for(let j=0;j<count;j++) {
      const x=7+(j+.5)*spacing;
      arch(x,radius*2,sill,spring,1.35,glass);
      for(const s of [-1,1]) {
        const left=x+s*radius,right=x+s*spacing*.5;
        band(Math.min(left,right),Math.max(left,right),sill,spring+radius,.8,house.wall);
        const p=at(left,.8),q=at(left,1.39);
        strip(s<0?p:q,s<0?q:p,y(sill),y(spring),reveal);
      }
      // Head and soffit. The apex reaches the continuous head band.
      const n=light?4:8;
      const point=(k,z)=>[at(x+radius*Math.cos(k*Math.PI/n),z),
        y(spring+radius*Math.sin(k*Math.PI/n))];
      for(let k=0;k<n;k++) {
        const a=point(k,.8),b=point(k+1,.8),c=point(k+1,1.39),d=point(k,1.39);
        for(const p of [a,b,c,a,c,d])vertex(...p,shade);
        const corner=[at(x+(k<n/2 ? radius : -radius),.8),y(spring+radius)];
        for(const p of [b,a,corner])vertex(...p,house.wall);
      }
    }
    for(const sign of [-1,1]) {
      const edge=front?14:0;
      const windows=long?3:2;
      for(let k=0;k<windows;k++) {
        const x=mid+sign*(edge+(mid-edge-7)*(k+.5)/windows);
        if(!long) {
          // Four dark entrances running down to the ground on the end.
          band(x-.86,x+.86,0,3.73,.96,chalk);
          band(x-.69,x+.69,0,3.56,.92,glass);
          if(!light) {
            band(x-.69,x+.69,2.53,2.63,.86,shade);
            band(x-.69,x+.69,.1,1.11,.86,door);
          }
          continue;
        }
        band(x-.86,x+.86,1.4,4.26,1.29,glass);
        if(!light) {
          band(x-.1,x+.1,1.4,4.26,1.2,chalk);
          band(x-.86,x+.86,2.98,3.13,1.15,chalk);
        }
      }
    }
    if(front) {
      // Stepped silhouette of the east entrance surround in the
      // illustration. Two smaller arches flank each side of the portal.
      for(const s of [-1,1]){
        const x=mid+s*9.31;
        band(x-3.83,x+3.83,0,6.59,1.02,house.wall);
        band(x-3.83,x+3.83,6.59,6.88,.72,chalk);
        soffit(x-3.83,x+3.83,6.59,.72,1.42,reveal);
        const end=x+s*3.83;
        strip(at(end,s>0?1.02:1.42),at(end,s>0?1.42:1.02),y(0),y(6.59),reveal);
        for(const t of [-1,1]){
          const u=x+t*1.86;
          arch(u,3.59,.25,4.42,.93,reveal);
          arch(u,2.94,.25,4.42,.84,glass);
          band(u-1.53,u+1.53,3.25,3.65,.71,chalk);
          band(u-.11,u+.11,.25,3.25,.68,reveal);
          if(!light) {
            for(const sign of [-1,1]) {
              const a=u+sign*1.61;
              band(a-.15,a+.15,.25,4.38,.69,chalk);
              band(a-.22,a+.22,4.29,4.5,.57,reveal);
              band(a-.22,a+.22,.25,.69,.58,reveal);
            }
            band(u-1.52,u+1.52,.46,1.29,.79,door);
            band(u-1.52,u+1.52,1.27,1.43,.74,chalk);
            band(u-.058,u+.058,3.65,5.87,.72,reveal);
          }
        }
      }
      band(mid-5.48,mid+5.48,0,11.37,1.01,house.wall);
      band(mid-5.48,mid+5.48,11.37,11.62,.78,chalk);
      soffit(mid-5.48,mid+5.48,11.37,.78,1.42,shade);
      for(const x of [mid-5.48,mid+5.48]){
        strip(at(x,x>mid?1.01:1.42),at(x,x>mid?1.42:1.01),y(6.88),y(11.37),reveal);
      }
      // Alternating courses turn back into the recess all the way to
      // the doors. The nested half cylinders enclose the soffit too.
      arch(mid,5.6,0,5.8,1,glass);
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
      // Set the steps inside the jambs. The public walk still runs
      // past the entrance. The drawing resolves no hardware or depth.
      for(let j=0;j<4;j++) {
        const z=.23*j, far=j===3?1.03:z+.23, h=.17*(j+1);
        band(mid-2.8,mid+2.8,h-.17,h,z,reveal);
        slab([at(mid-2.8,z),at(mid+2.8,z),at(mid+2.8,far),at(mid-2.8,far)],y(h),chalk);
      }
      band(mid-2.78,mid+2.78,.68,4.98,.99,door);
      band(mid-2.8,mid+2.8,4.98,5.28,.93,reveal);
      for(const side of [-1,1]) {
        const x=mid+side*1.39;
        band(x-1.19,x+1.19,1.85,4.76,.96,glass);
        band(x-.058,x+.058,1.85,4.76,.9,shade);
        band(x-1.19,x+1.19,3.69,3.81,.9,chalk);
        if(!light) {
          band(x-1.19,x+1.19,.9,1.61,.94,shade);
          band(x-1.09,x+1.09,1,1.51,.89,door);
          band(mid+side*.22-.045,mid+side*.22+.045,1.59,2.07,.9,reveal);
          // Radial fanlight bars above the two doors.
          for(const t of [.48,1.02]) {
            const u=mid+side*Math.cos(t)*2.74, h=5.8+Math.sin(t)*2.74;
            strip(at(mid-.07,.98),at(mid+.07,.98),y(5.8),y(h),reveal,at(u+.07,.98),at(u-.07,.98));
          }
        }
      }
      band(mid-.13,mid+.13,.68,8.52,.93,shade);
    }
  }
  tower(stack.pts,stack.base_m,stack.height_m,true);
}
