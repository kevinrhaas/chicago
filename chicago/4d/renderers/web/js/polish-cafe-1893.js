// SPDX-License-Identifier: GPL-3.0-or-later
// Polish Café, Union News bb. A Week at the Fair, pp. 167–168, shows
// two open galleries, bowed end balconies and a projecting entrance.
import { roofFlag } from './roof-cloth-1893.js';

export function drawPolishCafe(record,datum,bottom,{light,vertex,strip,walkEdges,decks}) {
  const part=record.parts[0], [a,b,,d]=part.pts;
  const plaster=part.wall, roof=part.roof, trim='#f4dfb2', ochre='#b88c5c';
  const oak='#684838', chestnut='#88543c', glass='#60767d';
  const floor=.036, upper=3.22, eave=6.15, ridge=part.height_m;
  const length=9.81, width=6.42, run=3.63, depth=1.48;
  // The long entrance faces the end of the mapped parade approach.
  let side=0;
  function xy(x,z) {
    const [u,v]=[[x,z],[-z,x],[-x,-z],[z,-x]][side];
    return [0,1].map(i=>a[i]+(.5+u/21.44)*(b[i]-a[i])+(.5+v/14.77)*(d[i]-a[i]));
  }
  function face(tint,p,q,r,s) {
    const put=([x,z,h])=>vertex(xy(x,z),datum+h,tint);
    put(p); put(q); put(r);
    if(s) { put(p); put(r); put(s); }
  }
  function box(l,r,f,t,lo,hi,tint) {
    const pts=[xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
    for(let i=0;i<4;i++) strip(pts[i],pts[(i+1)%4],datum+lo,datum+hi,tint);
    face(tint,[l,f,hi],[r,f,hi],[r,t,hi],[l,t,hi]);
    if(lo>floor) face(tint,[l,f,lo],[l,t,lo],[r,t,lo],[r,f,lo]);
  }
  function opening(x,z,y,w,h,door) {
    const u=door?113:1;
    strip(xy(x-w/2-.07,z),xy(x+w/2+.07,z),datum+y-.031,datum+y+h+.08,oak);
    const pane=(i,j)=>vertex(xy(x+(i-.5)*w,z-.02),datum+y+h*j,door?chestnut:glass,(u+109*i)/256,j);
    pane(0,0); pane(1,0); pane(1,1); pane(0,0); pane(1,1); pane(0,1);
    if(!light) box(x-w/2-.09,x+w/2+.09,z-.14,z,y+h+.04,y+h+.14,trim);
  }
  function urn(x,z) {
    // The print shows foliage at the balcony corners. Keep the small
    // clusters on their pedestals and inside the timber balustrade.
    box(x-.11,x+.11,z-.11,z+.11,upper,upper+.76,ochre);
    box(x-.15,x+.15,z-.15,z+.15,upper+.76,upper+.97,chestnut);
    box(x-.19,x+.19,z-.19,z+.19,upper+.97,upper+1.04,oak);
    for(let i=-3;i<=3;i++) {
      const h=upper+1.58-Math.abs(i)*.098;
      const tip=[x+.147*i,z-.1*Math.cos(i*3),h];
      const a=[x-.064,z,upper+1.04],b=[x+.064,z,upper+1.04];
      const c=i%2?'#537249':'#435f39';
      face(c,a,b,tip); face(c,b,a,tip);
    }
  }
  function rail(l,r,z,t,h) {
    const at=p=>xy(l+(r-l)*p,z+(t-z)*p);
    function board(a,b,y,high,col) {
      strip(at(a),at(b),datum+h+y,datum+h+high,col);
      strip(at(b),at(a),datum+h+y,datum+h+high,col);
    }
    board(0,1,0,.086,ochre);
    board(0,1,.62,.71,oak);
    const n=light?5:10;
    for(let j=0;j<n;j++) board((j+.25)/n,(j+.75)/n,.086,.62,trim);
  }
  function arch(l,r,z,y,high) {
    const m=(r+l)/2, w=(r-l)/2, n=light?4:8;
    const p=(i,s)=>[m-(w-s)*Math.cos(Math.PI*i/n),z,y+(.61-s)*Math.sin(Math.PI*i/n)];
    for(let i=0;i<n;i++) {
      const a=p(i,.086),b=p(i+1,.086),c=p(i+1,0),d=p(i,0);
      face(ochre,a,b,c,d); face(ochre,d,c,b,a);
    }
    if(!light) box(m-.05,m+.05,z-.05,z+.05,y+.54,high,trim);
  }
  box(-length,length,-width,width,bottom-datum,floor,ochre);
  decks?.push({id:record.id+':gallery',pts:[xy(-length,-width),xy(length,-width),
    xy(length,width),xy(-length,width)],y:datum+floor});
  // Recess the enclosed room behind both levels. At each street entrance
  // visitors can reach the doors and turn to follow the covered walk.
  for(side=0;side<4;side++) {
    const w=side%2?width:length, z=side%2?-length:-width;
    const bays=side%2?8:12, step=w*2/bays;
    const front=z+depth, edge=w-depth;
    const entrance=side<2;
    strip(xy(-edge,front),xy(edge,front),datum+floor,datum+eave,plaster);
    walkEdges(part,[xy(-edge,front),xy(edge,front)]);
    const balcony=side%2?edge:w;
    box(-balcony,balcony,z,front,upper-.18,upper,chestnut);
    for(let j=0;j<bays;j++) {
      const x=-w+j*step,r=x+step,m=(x+r)/2;
      const open=entrance&&Math.abs(m)<step;
      if(!open) {
        rail(x,r,z,z,floor);
        walkEdges(part,[xy(x,z),xy(r,z)]);
      }
      box(x-.061,x+.061,z-.061,z+.061,floor,eave,oak);
      walkEdges(part,[xy(x-.065,z),xy(x+.065,z)]);
      if(!light) {
        box(x-.098,x+.098,z-.098,z+.098,floor,floor+.31,ochre);
        // Hanging lamps below the end balcony shown on p. 167.
        if(entrance&&Math.abs(x)<step*2.5) {
          box(x-.044,x+.044,z-.31,z,2.2,2.26,oak);
          box(x-.085,x+.085,z-.37,z-.19,2.01,2.21,trim);
        }
        for(const h of [2.27,5.31]) box(x-.095,x+.095,z-.095,z+.095,h,h+.115,trim);
      }
      arch(x,r,z,2.36,upper-.18);
      arch(x,r,z,5.35,eave-.12);
      if(j>0&&j<bays-1) {
        opening(m,front-.024,open?floor:.73,1.19,open?2.35:1.72,open);
        opening(m,front-.024,upper+.35,1.19,1.92,false);
      }
      // The entrance balcony projects over the doors. The end
      // balcony sweeps a shallow arc between the outer posts.
      const bow=u=>entrance ? .72*Math.max(0,1-(u/(step*2))**2) : 0;
      const f=z-bow(x),t=z-bow(r);
      if(f!==z||t!==z) {
        const a=[x,f,upper],b=[r,t,upper],c=[r,z,upper],d=[x,z,upper];
        const triangle=(p,q,r)=>{
          face(chestnut,p,q,r);
          const underside=([x,z])=>[x,z,upper-.18];
          face(oak,underside(r),underside(q),underside(p));
        };
        if(f!==z) triangle(a,b,d);
        if(t!==z) triangle(b,c,d);
        strip(xy(x,f),xy(r,t),datum+upper-.18,datum+upper,ochre);
      }
      rail(x,r,f,t,upper);
      if(j===0||entrance&&Math.abs(Math.abs(x)-step)<.01) urn(x,f);
    }
    const lip=z-.48;
    const soffit=side%2?edge:w+.48;
    box(-soffit,soffit,lip,front,eave-.12,eave,oak);
    const p=(u,s)=>[u*(1-s)+(side%2?0:Math.sign(u)*run*s),
      lip*(1-s)-(side%2?run*s:0),eave+(ridge-eave)*s];
    const span=w+.48;
    face(roof,p(-span,0),p(span,0),p(span,1),side%2?null:p(-span,1));
    if(!light) for(let j=1;j<19;j++) {
      const s=j/19,h=s+.008;
      const up=(x,s)=>{const a=p(x,s);a[2]+=.012;return a;};
      face('#8a4739',up(-span,s),up(span,s),up(span,h),up(-span,h));
    }
  }
  side=0;
  box(-run-.08,run+.08,-.086,.086,ridge-.12,ridge+.07,chestnut);
  // A small hipped hood over the front balcony. The poles and bunting
  // follow the illustration. The colors of the little pennants are inferred.
  const tip=[0,-5.36,7.47],left=[-2.38,-7.27,eave],right=[2.38,-7.27,eave];
  face(roof,left,right,tip); face(roof,right,[2.38,-4.26,eave],tip);
  face(roof,[-2.38,-4.26,eave],left,tip);
  box(-2.38,2.38,-7.27,-6.89,eave-.13,eave,ochre);
  function flag(x,z,y,h,w,standard) {
    box(x-.028,x+.028,z-.028,z+.028,y-.12,y+h,oak);
    const [e,n]=xy(x,z);
    roofFlag(vertex,[e,n],[e+w,n],datum+y+h-.035,w*.52,light,standard?
      {colors:['#b54239','#fff0d7'],bands:13,canton:'#384563',stars:true}:
      {colors:['#fff0d7','#b54239'],tip:.06});
  }
  for(let j=-5;j<=5;j++) {
    const standard=Math.abs(j)===5;
    flag(j*run/5,0,ridge,standard?2.45:.76,standard?1.43:.51,standard);
  }
  flag(tip[0],tip[1],tip[2],2.62,1.93,false);
}
