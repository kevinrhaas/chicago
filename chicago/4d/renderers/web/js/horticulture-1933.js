/** Horticultural Building, 1933. April Sanborn sheet 2, Guide pp. 80–81
 * and Official View Book leaf 52. Both exterior views are illustrations.
 * See HORTICULTURE.md for the inferred dimensions of the garden screens. */
import { facadeFrame } from './exhibition-facades-1933.js';

const chalk='#fff5dd', ash='#c7beab', ink='#20283e', blue='#263e63';
const brass='#e5c84f', orange='#da4624', rust='#a22d1f';
const laurel='#214332', moss='#5a7939', glass='#557377';
const trellisWidth=8.6, planterWidth=trellisWidth+.6;

// Freestanding elements are measured out from the local facade, so that
// each pair of trellises follows the slight turn in its wing.
function garden(face,datum,{strip,slab,vertex,light,topiary}) {
  const {xy}=face;
  function box(l,r,back,front,lo,hi,tint,side=tint) {
    const a=xy(l,front), b=xy(r,front), c=xy(r,back), d=xy(l,back);
    const y=datum+lo, z=datum+hi;
    strip(a,b,y,z,tint); strip(b,c,y,z,side);
    strip(c,d,y,z,side); strip(d,a,y,z,side);
    slab([a,b,c,d],z,tint);
    if (lo>.1) {
      vertex(d,y,side); vertex(c,y,side); vertex(b,y,side);
      vertex(d,y,side); vertex(b,y,side); vertex(a,y,side);
    }
  }

  // Clipped mass in the permanent facade batch. Close foliage shares
  // the fair hedge atlas. Each run follows its own wing and planter datum.
  function shrub(x,out,w,depth,h,leaf) {
    const [e,n]=xy(x,out),[u,v]=xy(x+1,out);
    topiary?.push(['topiary',e,n,h-.46,Math.atan2(n-v,u-e)*180/Math.PI,leaf,w,depth,datum+.46]);
    const count=light?7:12;
    const ring=r=>Array.from({length:count},(_,i)=>{
      const a=i*2*Math.PI/count;
      const t=r*(.97+.04*Math.sin(x+a*5));
      return xy(x+w*t*Math.cos(a),out-depth*t*Math.sin(a));
    });
    let base=ring(.82),y=datum+.22,shade='#152f20';
    for(const [r,f,tint] of [[.90,.37,'#223e24'],[1,.66,leaf],[.92,.84,'#3c5d32'],[.56,1,moss]]) {
      const next=ring(r),z=datum+h*f;
      for(let i=0;i<count;i++) {
        const j=(i+1)%count;
        vertex(base[i],y,shade); vertex(base[j],y,shade); vertex(next[j],z,tint);
        vertex(base[i],y,shade); vertex(next[j],z,tint); vertex(next[i],z,tint);
      }
      base=next; shade=tint; y=z;
    }
    slab(base,y,moss);
  }

  function planted(kind,x,out,w,height,depth,colour,base) {
    const [e,n]=xy(x,out), [a,b]=xy(x+1,out);
    topiary?.push([kind,e,n,height,Math.atan2(n-b,a-e)*180/Math.PI,colour,w,depth,datum+base]);
  }

  function trellis(x) {
    const h=16.1, w=trellisWidth, l=x-w/2, r=x+w/2;
    const back=.83, front=2.72;
    box(l-.3,r+.3,.5,3.06,0,.46,ash);
    box(l-.34,r+.34,.47,3.1,.41,.49,chalk,ash);
    box(l-.19,r+.19,.61,2.96,.49,.51,'#503720');
    planted('vine',l,front,1,5.3+.77*Math.cos(x),1,'#c84a54',.51);
    planted('vine',r,front,1,4.88+.91*Math.sin(x),1,'#e1ab93',.51);
    for (let i=0;i<=3;i++) {
      const u=l+w*i/3;
      for (const v of [back,front]) {
        box(u-.085,u+.085,v-.085,v+.085,.46,h,blue);
        if (!light) {
          for (const d of [-.22,.22]) {
            face.panel(u+d-.035,u+d+.035,.46,h,blue,v+.03);
          }
        }
      }
      if (i<3) shrub(u+w/6,1.72,1.19,.85,5.95-i*.32,laurel);
    }
    // Leave the steel cage open to the sky. Thin diagonal gold ties
    // alternate along each vertical bay in the colour plate.
    const levels=light?5:9;
    for (let i=1;i<=levels;i++) {
      const z=.46+(h-.46)*i/levels;
      for (const d of [back,front]) box(l,r,d-.06,d+.06,z-.13,z,blue);
      for (const a of [l,r]) box(a-.075,a+.075,back,front,z-.125,z-.01,blue);
      if (!light) {
        for (let j=0;j<3;j++) {
          const u=l+w*j/3;
          const y=datum+z-.11, low=y-(h-.46)/levels;
          // Sloping strip in the vertical plane, visible from the lagoon.
          const p=xy(u+.4,front-.09), q=xy(u+w/3-.4,front-.09);
          const s=i%2 ? low : y, t=i%2 ? y : low;
          vertex(p,s,brass); vertex(q,t,brass); vertex(q,t+.1,brass);
          vertex(p,s,brass); vertex(q,t+.1,brass); vertex(p,s+.1,brass);
        }
      }
    }
  }
  return {box,shrub,trellis,planted};
}

function wing(face,h,datum,api) {
  const {w,panel,ledge}=face;
  const {box,shrub,trellis,planted}=garden(face,datum,api);
  const sill=4.52;
  const screens=[w*.34,w*.66];
  panel(0,w,0,sill,ink,.04);
  for (let i=0;i<8;i++) {
    const l=i*w/8, r=l+w/8;
    ledge(l,l+1.02,.02,sill,brass,.48,ash);
    if (!api.light) {
      panel(l+1.2,r-.18,.38,sill-.4,blue,.08);
      panel(l+1.21,r-.19,3.06,3.16,ink,.11);
      panel(l+1.33,l+1.44,.38,sill-.4,glass,.12);
    }
    // Clip the flower boxes at the freestanding trellis bases.
    let a=l+.15, b=r-.15;
    for (const u of screens) {
      if (a<u) b=Math.min(b,u-planterWidth/2-.03);
      else a=Math.max(a,u+planterWidth/2+.03);
    }
    if (b-a<.6) continue;
    box(a,b,.58,2.47,0,.48,chalk,ash);
    const width=Math.min(1.74,(b-a)*.45);
    shrub((a+b)/2,1.42,width,.77,1.85+(i%3)*.24,i%2 ? moss : laurel);
    box(a-.04,b+.04,.54,2.51,.405,.48,chalk,ash);
    planted('flowerbed',(a+b)/2,2.23,b-a-.16,.47,.41,
      ['#f4e2c0','#df7963','#e3b243'][i%3],.48);
  }
  ledge(0,w,sill,sill+.2,blue,.64,ink);
  ledge(0,w,h-.21,h,chalk,.16,ash);
  screens.forEach(trellis);
}

// The small notch in Sanborn's west wall is about half the width of
// the high hall. The red, five-bay frame stands in front of this recess.
function portal(face,datum,api) {
  const {w,panel,ledge}=face;
  const {box,shrub}=garden(face,datum,api);
  const h=17.05, bay=w/5;
  panel(.08,w-.08,.02,3.65,blue,.05);
  for (let i=0;i<=5;i++) {
    const x=bay*i;
    for (const d of [.47,3.54]) {
      box(x-.21,x+.21,d-.2,d+.2,.01,h-.44,orange,rust);
    }
    box(x-.21,x+.21,.27,3.74,h-.44,h,orange,rust);
    if (i===5) continue;
    for (const d of [.47,3.54]) {
      box(x+.21,x+bay-.21,d-.2,d+.2,h-.44,h,orange,rust);
    }
    const mid=x+bay/2;
    panel(mid-1.62,mid+1.62,0,3.56,ink,.08);
    for (const side of [-1,1]) {
      const u=mid+.78*side;
      panel(u-.7,u+.7,.36,2.62,glass,.11);
      if (!api.light) panel(mid+.14*side-.04,mid+.14*side+.04,1,1.5,brass,.16);
    }
    panel(mid-1.47,mid+1.47,2.81,3.38,glass,.11);
    if (!api.light) {
      panel(mid-1.67,mid+1.67,4.03,12.41,'#e2e2cf',.06);
      for (let k=-1;k<=1;k++) {
        const t=mid+k*.94;
        ledge(t-.085,t+.085,4.04,12.42,ash,.22);
      }
    }
  }
  ledge(.05,w-.05,3.64,3.97,chalk,1.67,ash);
  for (const x of [-4.65,w+4.65]) {
    box(x-2.66,x+2.66,2.25,4.42,0,.51,ash);
    shrub(x,3.31,2.25,1,6.73,laurel);
    shrub(x+1.47,3.35,1.19,.93,4.81,moss);
    shrub(x-1.47,3.35,1.19,.93,4.81,moss);
  }
}

// Breaks in the east division line on sheet 2. Locations and lengths
// are fractions of each wing, measured from its southern end.
const openings=[
  [[.262,.14],[.795,.142]],
  [[.295,.187],[.755,.089]],
  [[.211,.106],[.844,.035]]
];
function gardenDoors({panel,ledge,w},part,light) {
  for (const [center,width] of openings[part-1]) {
    const l=w*(center-width/2), r=w*(center+width/2);
    const n=Math.max(2,Math.round((r-l)/1.25)), pitch=(r-l)/n;
    panel(l,r,0,3.61,ink,.086);
    for (let i=0;i<n;i++) {
      const x=l+i*pitch;
      panel(x+.07,x+pitch-.07,.32,2.72,glass,.11);
      if (!light) {
        panel(x+.07,x+pitch-.07,2.88,3.48,glass,.11);
        panel(x+.14,x+.19,1.04,1.56,brass,.13);
      }
    }
    ledge(l-.15,r+.15,3.61,3.85,blue,.32,ash);
  }
}

// The thin 16-foot band in the April plan follows the east wall to
// the 24-foot return. Span the existing garden path without closing it.
function gardenSide(parts,frame,datum,api) {
  const [spur,north,,south]=parts;
  const face=frame(south.pts[0],north.pts[0]);
  const {xy,w}=face;
  const {box,planted}=garden(face,datum,api);
  const h=16*.3048;
  // Use the southern edge of the return to clip the eave.
  const [tip,heel]=spur.pts.slice(2);
  const end=heel.map((v,i)=>v+(tip[i]-v)*.05);
  const outline=[xy(0,6.08),end,heel,spur.pts[0],xy(w-.68,-.84),xy(0,-.84)];
  for (const [i,a] of outline.entries()) {
    api.strip(a,outline[(i+1)%outline.length],datum+h-.37,datum+h,chalk);
  }
  api.slab(outline,datum+h,'#a59984');
  // Split the soffit at the inside corner where the gallery narrows.
  const [a,b,c,d,e,f]=outline;
  for (const tri of [[a,c,b],[a,f,c],[c,f,e],[c,e,d]]) {
    for (const pt of tri) api.vertex(pt,datum+h-.37,ash);
  }
  const length=Math.hypot(end[0]-outline[0][0],end[1]-outline[0][1]);
  for (let j=0;j<21;j++) {
    const x=.64+(length-1.28)*j/20;
    box(x-.17,x+.17,5.31,5.65,0,h-.37,brass,ash);
    // Keep the full floor clear inside the garden gallery.
    box(x-.24,x+.24,5.23,5.73,0,.28,ash);
    box(x-.225,x+.225,5.25,5.71,h-.77,h-.55,blue);
    if (!api.light) {
      box(x-.105,x+.105,0,5.98,h-.55,h-.37,ash,blue);
      box(x-.26,x+.26,5.2,5.76,h-.83,h-.77,chalk);
    }
    if (j===1 || j===19)
      planted('vine',x,5.81,1,3.89,1,'#cd7972',0);
  }
}

// Guide p. 81 describes concealed skylights. Only the elevated roof
// view reveals these low strips. Their count and spacing are inferred.
function roofLights(face,h,datum,{slab,light}) {
  const {xy,w}=face;
  const pane=(x,y,dx,dy,z,tint)=>slab(
    [xy(x,-y),xy(x+dx,-y),xy(x+dx,-y-dy),xy(x,-y-dy)],datum+h+z,tint);
  for (const y of [7,15]) {
    pane(3,y,w-6,3.6,-.12,ink);
    const count=light?5:15, pitch=(w-6.28)/count;
    for (let i=0;i<count;i++) {
      pane(3.14+i*pitch,y+.14,pitch-.09,3.32,-.05,'#a7bfc1');
    }
  }
}

export function drawHorticulture(record,datum,bottom,api) {
  const {strip,slab,light}=api;
  const frame=facadeFrame(datum,api);
  for (const [i,part] of record.parts.entries()) {
    const {pts,height_m:h}=part;
    const roof=[];
    // All four source quadrilaterals run clockwise.
    for (let k=3;k>=0;k--) {
      const a=pts[(k+1)%4], b=pts[k];
      const face=frame(a,b), {w,xy,panel,ledge}=face;
      roof.push(a);
      if (k===2 && i===2) {
        const left=w*.237, right=w-left;
        const notch=[xy(left),xy(left,-1.77),xy(right,-1.77),xy(right)];
        roof.push(...notch);
        const wall=[a,...notch,b];
        for (let j=0;j<5;j++) strip(wall[j],wall[j+1],bottom,datum+h,chalk);
        for (const x of [0,right]) {
          const l=x===0?left-2.2:x;
          panel(x,x+left,h-2.7,h,brass,.04);
          ledge(l,l+2.2,0,h,ink,.12);
          ledge(x,x+left,h-2.87,h-2.69,blue,.19);
        }
        portal(frame(notch[1],notch[2]),datum,api);
        roofLights(face,h,datum,api);
      } else {
        strip(a,b,bottom,datum+h,chalk);
        if (k===2 && i>0) wing(face,h,datum,api);
        else if (i===0 || k===0 || (k===3 && i===1) || (k===1 && i===3)) {
          if (i>0 && k===0) gardenDoors(face,i,light);
          panel(0,w,0,.52,ash,.05);
          ledge(0,w,h-.29,h-.1,ash,.22);
          if (!light) {
            for (let x=2;x<w-.04;x+=3.6) panel(x,x+.035,.52,h-.29,ash,.03);
          }
        }
      }
    }
    if (i===2) {
      slab(roof,datum+h-.18,'#90948c');
      for (const [j,a] of roof.entries()) {
        const b=roof[(j+1)%roof.length];
        api.strip(b,a,datum+h-.18,datum+h,ash);
      }
    } else slab(roof,datum+h,'#9d9382');
  }
  gardenSide(record.parts,frame,datum,api);
}
