// SPDX-License-Identifier: GPL-3.0-or-later
// T-4717, B85. Official Guide p. 186. The south bay in the curved arcade,
// its sign and the furniture are estimates. See LIBRARY.md.
import { signWriter } from './exhibition-signs-1933.js';

export function readingRoom(part,face,datum,bottom,api) {
  const {strip,slab,light,walkEdges}=api;
  const {xy,w,panel,ledge}=face;
  const blue='#275783', red='#b53927', ivory='#fff0cc', straw='#eeb644',
    oak='#a87947', edge='#644331', trim='#37685e', page='#f2deb6';
  const mid=w/2, floor=.082, back=-5.1, left=.85, right=w-.85;
  // z increases toward Magic Mountain. A box has its front at z1.
  const rect=(a,b,z0,z1)=>[xy(a,z1),xy(b,z1),xy(b,z0),xy(a,z0)];
  function box(a,b,z0,z1,y,h,color) {
    const p=rect(a,b,z0,z1);
    for(let i=0;i<4;i++) strip(p[i],p[(i+1)%4],datum+y,datum+h,color);
    slab(p,datum+h,color);
    strip(p[0],p[3],datum+y,datum+y,color,p[2],p[1]);
  }
  function obstacle(...args) {
    const p=rect(...args);
    walkEdges(part,[...p,p[0]]);
  }
  const base=rect(left,right,back,0);
  api.decks.push({id:'enchanted_island:library',kind:'terrace',pts:base,noFall:true,y:datum+floor});
  box(left,right,back,0,-.11,floor,'#b78659');
  if(!light)for(let z=-.18;z>back;z-=.18)
    slab(rect(left,right,z-.006,z),datum+floor+.002,'#996d4b');
  box(left,right,back,0,3,3.05,'#eddfba');
  box(left,right,back-.05,back,floor,3,'#ead5aa');
  for(const x of [left-.07,right])box(x,x+.07,back,0,floor,3,'#ddc79e');
  for(const x of [left,right-.04])box(x,x+.04,back,0,floor,.38,trim);
  box(left,right,back,back+.04,floor,.38,trim);
  const [p,q,r,s]=part.pts;
  walkEdges(part,[s,p,q,r,xy(mid+.98),xy(mid+.98,-.12),xy(right,-.12),
    xy(right,back),xy(left,back),xy(left,-.12),xy(mid-.98,-.12),xy(mid-.98),s]);

  // A low sill under the two shop windows. The middle is a clear opening.
  panel(0,w,2.5,part.height_m,blue,0);
  ledge(0,w,part.height_m-.26,part.height_m,straw,.23);
  for(const [a,b] of [[0,left],[right,w]])panel(a,b,bottom-datum,2.5,blue,0);
  for(const [a,b] of [[left,mid-.98],[mid+.98,right]]) {
    box(a,b,-.12,0,bottom-datum,.64,blue);
    box(a,b,-.16,.07,.64,.705,ivory);
    for(let j=0;j<=3;j++) {
      const x=a+.05+j*(b-a-.1)/3;
      box(x-.045,x+.045,-.12,.02,.705,2.5,ivory);
    }
    api.glazing?.strip(xy(a,-.06),xy(b,-.06),datum+.705,datum+2.5);
    box(a,b,-.1,.013,2.03,2.08,ivory);
  }
  box(left,right,-.13,.025,2.5,3,blue);
  // Red and white stripes beneath the yellow roof in the Official View Book.
  for(let i=0;i<24;i++) {
    const a=w*i/24,b=w*(i+1)/24,c=i%2?ivory:red;
    strip(xy(a,.85),xy(b,.85),datum+2.92,datum+3.54,c,xy(b),xy(a));
    panel(a,b,2.72,2.92,c,.85);
  }
  box(mid-1.48,mid+1.48,.828,.90,2.52,3.04,trim);
  signWriter(datum,api)(face,'LIBRARY',mid-1.19,2.62,.315,ivory,{inlay:true,depth:.91});

  // Child-height shelving, illustrated covers and blank spine labels.
  const cloth=[red,blue,'#c48b3c',trim,'#875345','#567d92'];
  const x0=mid-2.1, x1=mid+2.1;
  obstacle(x0,x1,back,back+.41);
  box(x0,x1,back,back+.08,floor,1.41,edge);
  for(let j=0;j<=4;j++){
    const x=x0+j*1.04;
    box(x,x+.04,back+.08,back+.39,floor,1.41,oak);
  }
  for(let j=0;j<=3;j++){
    const h=.23+j*.4;
    box(x0,x1,back+.08,back+.4,h-.045,h,oak);
    if(j===3)break;
    for(let k=0;k<4;k++) {
      const x=x0+k*1.04+.055, displayLeft=(j+2*k)%3===1;
      for(let i=0;i<10;i++) {
        const a=x+i*.066+(displayLeft ? .27 : 0),b=a+.061,y=h+.19+((5*i+k+3*j)%7)*.022;
        const z=back+.34-(i%3)*.014;
        const c=cloth[(i*7+j+2*k)%6];
        if(light) panel(a,b,h,y,c,z);
        else {
          box(a,b,back+.09,z,h,y,c);
          panel(a+.008,b-.008,h+.06,h+.079,page,z+.002);
        }
      }
      const a=displayLeft?x:x+.685;
      box(a,a+.235,back+.29,back+.34,h,h+.31,cloth[(3*k+j)%6]);
      panel(a+.025,a+.21,h+.095,h+.26,page,back+.343);
      panel(a+.05,a+.18,h+.125,h+.215,cloth[(k+j+1)%6],back+.346);
    }
  }

  // Two facing chairs, 33 cm high, and a book laid open on the reading table.
  const x=2.68, y=floor+.59, z=-2.5;
  const legs=(u,v,a,b,h)=>{
    for(const dx of [-a,a])for(const dz of [-b,b])
      box(u+dx-.025,u+dx+.025,v+dz-.025,v+dz+.025,floor,h,edge);
  };
  legs(x,z,.53,.34,y-.05);
  box(x-.64,x+.64,z-.435,z+.435,y-.05,y,oak);
  obstacle(x-.64,x+.64,z-.435,z+.435);
  for(const dir of [-1,1]) {
    const a=x+dir*.87, b=a+dir*.19;
    legs(a,z,.15,.16,floor+.29);
    box(a-.205,a+.205,z-.21,z+.21,floor+.29,floor+.33,trim);
    for(const v of [z-.17,z+.17])box(b-.022,b+.022,v-.022,v+.022,floor+.33,floor+.68,oak);
    box(b-.03,b+.03,z-.21,z+.21,floor+.55,floor+.70,trim);
    obstacle(a-.215,a+.215,z-.21,z+.21);
  }
  box(x-.21,x+.21,z-.16,z+.16,y,y+.014,red);
  for(const dx of [-.192,.009]) {
    box(x+dx,x+dx+.183,z-.145,z+.145,y+.014,y+.032,page);
    const start=x+dx+.03;
    const print=(points,h,c)=>slab(points.map(([a,b])=>xy(start+a,z+b)),datum+y+h,c);
    slab(rect(start,start+.123,z-.1,z+.025),datum+y+.034,'#7aafbc');
    print([[0,.025],[0,-.02],[.123,-.02],[.123,.025]],.035,blue);
    if(dx<0) {
      print([[0,-.01],[.043,-.083],[.084,-.036],[.103,-.059],[.123,-.01]],.036,trim);
    } else {
      print([[.012,-.01],[.112,-.01],[.098,.009],[.03,.009]],.036,red);
      print([[.014,-.015],[.063,-.089],[.063,-.015]],.036,ivory);
      print([[.068,-.015],[.068,-.069],[.099,-.015]],.036,straw);
    }
    if(!light)for(let j=0;j<4;j++) {
      const v=z+.052+j*.016;
      slab(rect(start,start+(j===3 ? .072 : .123),v,v+.004),datum+y+.034,edge);
    }
  }

  // Low return desk, with a raised tray around the returned books.
  const u=w-2.72;
  obstacle(u-.82,u+.82,-2.78,-2.04);
  box(u-.75,u+.75,-2.73,-2.1,floor,.835,oak);
  box(u-.82,u+.82,-2.78,-2.04,.835,.89,edge);
  box(u-.54,u+.54,-2.113,-2.088,.39,.70,trim);
  signWriter(datum,api)(face,'RETURN',u-.456,.465,.145,ivory,{depth:-2.08,inlay:true});
  for(const v of [u-.51,u+.48])box(v,v+.03,-2.66,-2.13,.89,.96,oak);
  box(u-.48,u+.48,-2.66,-2.63,.89,.96,oak);
  for(let i=0;i<3;i++){
    const a=u-.16+i*.023, h=.89+i*.055;
    box(a,a+.31,-2.49,-2.26,h,h+.055,cloth[i]);
    panel(a+.009,a+.30,h+.009,h+.046,page,-2.258);
  }
}
