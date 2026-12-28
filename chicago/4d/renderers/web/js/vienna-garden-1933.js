// SPDX-License-Identifier: GPL-3.0-or-later
// B102. The upper photograph on Official Guide p. 134. The tablecloths
// pictured below it belong to Mueller-Pabst. See VIENNA-GARDEN.md.
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { meshKit } from './island-south-1933.js';

const pale='#f8efda', trim='#403b37', shadow='#362f2b', glass='#45616b';
const paving=.077;

export function drawViennaGarden(record,datum,bottom,api) {
  const [part]=record.parts, p=part.pts, frame=facadeFrame(datum,api);
  const f=frame(p[8],p[7]), {xy,w,panel}=f;
  const k=meshKit(datum,api), word=signWriter(datum,api);
  const {strip,slab,light}=api;
  function plan(x,z,width,depth) {
    return [[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>xy(x+a*width/2,z+b*depth/2));
  }
  function solid(x,z,width,depth,low,high,tint,top=tint) {
    k.box(plan(x,z,width,depth),low,high,tint,top);
  }
  const block=pts=>api.walkEdges(part,[...pts,pts[0]]);
  block(p);
  // Carry the long horizontal bands around the returns. Retain the
  // recorded 22 ft maximum at the raised room behind the right end.
  const roof=4.47, head=2.68;
  slab(p,datum+roof,'#766c61');
  for(let j=0;j<p.length;j++){
    const a=p[j], b=p[(j+p.length-1)%p.length];
    const side=frame(a,b), length=side.w;
    strip(a,b,datum+head,datum+4.12,pale);
    strip(a,b,datum+4.12,datum+roof,trim);
    side.ledge(0,length,3.84,3.89,trim,.31);
    if(j===8)continue;
    if(j===9) {
      side.panel(0,length,.085,head,shadow,-.84);
      side.ledge(0,length,.08,1.01,pale,.015);
      side.ledge(0,length,1.01,1.095,trim,.195);
      side.ledge(0,.2,1.05,head,pale,.09);
      strip(a,b,bottom,datum+.09,trim);
      k.box([a,b,side.xy(length,-.9),side.xy(0,-.9)],head-.03,head+.06,'#766351');
      strip(side.xy(0,-.84),a,datum+1,datum+head,pale);
      continue;
    }
    strip(a,b,bottom,datum+head,pale);
    side.panel(0,length,0,.21,trim,.01);
    const count=Math.floor(length/3.2);
    for(let i=0;i<count;i++){
      const x=length*(i+.5)/count, door=i===Math.floor(count/2)&&length>9;
      side.panel(x-1.22,x+1.22,door ? .1 : .63,2.55,glass,.025);
      for(const dx of [-.61,0,.61])side.panel(x+dx-.038,x+dx+.038,.1,2.55,pale,.045);
      side.panel(x-1.22,x+1.22,2.02,2.09,pale,.046);
      if(door)side.panel(x-.59,x+.59,.1,.67,'#596655',.05);
    }
  }
  const raised=plan(23,-3.3,4.4,4.1);
  k.box(raised,roof-.05,part.height_m,pale,'#746b5c');
  raised.forEach((a,i)=>{
    const side=frame(a,raised[(i+1)%4]);
    for(let j=0;j<4;j++)side.panel(.2+j*.94,1+j*.94,5.48,6.25,glass,.02);
  });
  // The guide photograph's slender finned mast rises just beyond
  // the rooftop room. Only the View Book suggests a red accent.
  // At the published approach angle, the shaft clears the room's right edge.
  const mx=28.55, mz=-2.28, mast=xy(mx,mz);
  k.post(mast,.29,roof,10.95,'#ab513a',8);
  for(let j=0;j<=26;j++){
    if(light && j%2)continue;
    const y=5.71+.2*j;
    k.box(k.circle(mast,.45,8),y,y+.043,'#dac5a3');
  }
  for(const side of [-1,1]){
    solid(mx+side*.283,mz,.052,.053,roof,10.95,pale);
    solid(mx,mz+side*.283,.052,.053,roof,10.95,pale);
  }
  // Thin projecting glass hood over the sign. The black divisions
  // incline with it, and the dark cap stays well above the letters.
  strip(xy(0,.315),xy(w,.315),datum+3.89,datum+4.12,'#abc0bd',xy(w,.035),xy(0,.035));
  solid(w/2,.025,w,.053,4.09,4.145,trim);
  for(let j=0;j<=30;j++){
    const x=j*(w-.04)/30;
    strip(xy(x,.32),xy(x+.04,.32),datum+3.89,datum+4.12,trim,xy(x+.04,.043),xy(x,.043));
  }
  word(f,'VICTOR VIENNA GARDEN CAFE',5.95,3.18,.411,trim,{width:10.7,gap:.118,space:.34,radius:.084,depth:.055});

  // Open corner bar and folding window leaves. Dark returns, a back
  // wall and a serving shelf give the opening depth from the walk.
  strip(p[8],p[7],bottom,datum+.085,trim);
  panel(0,w,.08,head,shadow,-1.2);
  solid(w/2,-.61,w,1.22,head-.03,head+.07,'#766351');
  solid(w/2,-.6,w,1.2,.02,.087,'#877869');
  for(const x of [.08,4.9,w-.08])solid(x,-.52,.16,1.34,.08,head,pale);
  solid(2.45,-.13,4.74,.37,.08,1.01,pale);
  solid(2.45,-.13,4.74,.4,.08,.235,trim);
  solid(2.45,-.1,4.87,.62,1.01,1.095,trim,'#c7ad84');
  solid(1.58,-1.13,1.3,.17,1.23,2.14,'#eadab4');
  word({xy:(x,z)=>xy(x,z-1.045)},'BEER',1.16,1.46,.235,trim,{width:.84,gap:.034,depth:.024});
  if(!light){
    solid(3.47,-1.04,1.89,.28,1.4,1.46,'#846045');
    for(let i=0;i<7;i++){
      const q=xy(2.73+.246*i,-1);
      const c=i%2?'#635036':'#496056';
      k.post(q,.069,1.46,1.69,c);
      k.cap(k.circle(q,.069,6),1.69,c);
      k.post(q,.026,1.69,1.8,c);
      k.post(q,.071,1.5,1.61,i%3?pale:'#cc9461');
    }
    for(let i=0;i<4;i++){
      const q=xy(3.85+.155*i,-.04);
      k.post(q,.049,1.095,1.24,'#b9cec7');
      k.cap(k.circle(q,.049,6),1.24,pale);
    }
  }
  for(let i=0;i<4;i++){
    const mid=4.98+(i+.5)*(w-5.06)/4;
    if(!light){
      solid(mid,-1.09,1.81,.17,.19,2.49,'#594d3d');
      solid(mid,-.94,1.65,.13,.19,2.36,'#463931');
      solid(mid,-.865,.056,.036,.19,2.36,'#816953');
    }
    for(const side of [-1,1]){
      const x=mid+side*1.42;
      solid(x,-.12,1.02,.18,.085,head,pale);
      panel(x-.413,x+.413,.69,2.5,glass,-.021);
      if(!light)for(const y of [1.12,1.57,2.02])panel(x-.42,x+.42,y,y+.045,pale,.006);
      solid(x+side*.49,0,.084,.135,.08,head,pale);
    }
  }

  // The garden abuts the existing 82 mm door pavement. Do not cover
  // its surface or the host's post. Split the border at the approach.
  solid(9.4,3.24,18.8,3.04,-.09,paving,'#a19a87','#d8cbae');
  for(const [l,r] of [[.72,6.95],[10,18.2]]){
    const border=plan((l+r)/2,4.36,r-l,.53);
    block(border);
    k.box(border,paving,.29,'#bcb392','#514334');
    const count=Math.ceil((r-l)/.46);
    for(let i=0;i<count;i++){
      const end=i===0||i===count-1;
      const x=l+(i+.5)*(r-l)/count;
      const q=xy(x,4.35+.05*Math.sin(3*i));
      const h=end?1.32:.687+.091*Math.sin(i*1.7);
      const low=k.circle(q,.25,5), high=k.circle(q,end ? .05 : .18,5,.22);
      for(let j=0;j<5;j++){
        const m=(j+1)%5;
        strip(low[j],low[m],datum+.285,datum+h,['#405636','#5a703c','#6f834c'][(i+j)%3],high[m],high[j]);
      }
      k.cap(high,h,'#829355');
      if(!light)for(let j=0;j<5;j++){
        const a=low[j%5],b=low[(j+1)%5];
        const tip=[...high[(j+1)%5],h+.13*Math.sin(i+j*4)];
        k.tri([...a,.34],[...b,.41],tip,j%2?'#637e4d':'#385534');
        k.tri([...b,.41],[...a,.34],tip,'#586536');
      }
    }
  }
  // The southernmost shade is already a placed furnishing. Fit the
  // table to its pole. Each of the other four has a pale scalloped hem.
  const tables=[[2.15,2.85],[5.5,2.85],[10.7,2.85],[13.68,2.85],[16.66,2.79]];
  for(const [index,[x,z]] of tables.entries()){
    const q=xy(x,z);
    block(plan(x,z,2.15,.88));
    k.post(q,.068,paving,.79,trim);
    k.box(k.circle(q,.475,light?8:16),.79,.845,'#805938','#ebd8b6');
    for(const side of [-1,1]){
      const u=x+side*.79, back=u+side*.212;
      solid(u,z,.43,.455,.485,.538,'#765337');
      for(const dz of [-.19,.19]){
        solid(back,z+dz,.037,.037,paving,1,trim);
        solid(u-side*.177,z+dz,.037,.037,paving,.485,trim);
      }
      solid(back,z,.04,.42,.918,1,trim);
      if(!light){
        for(const dz of [-.07,.07])solid(back,z+dz,.025,.024,.538,.92,trim);
        k.box(k.circle(xy(x+side*.274,z),.118,10),.845,.865,pale);
        const cup=xy(x+side*.18,z+side*.19);
        k.post(cup,.044,.845,.955,'#d7e1d9');
        k.cap(k.circle(cup,.044,6),.955,'#684631');
      }
    }
    if(index===tables.length-1)continue;
    k.post(q,.028,.845,2.69,trim);
    const n=light?10:16, rim=k.circle(q,1.16,n), crown=k.circle(q,.63,n);
    for(let i=0;i<n;i++){
      const j=(i+1)%n, a=rim[i], b=rim[j], tone=i%2?'#f2e7c9':'#fff8e8';
      k.two([...a,2.24],[...b,2.24],[...crown[j],2.52],[...crown[i],2.52],tone);
      k.tri([...crown[i],2.52],[...crown[j],2.52],[...q,2.65],tone);
      k.tri([...crown[j],2.52],[...crown[i],2.52],[...q,2.65],'#cabfa4');
      const drop=[(a[0]+b[0])/2,(a[1]+b[1])/2,2.145];
      k.tri([...a,2.24],drop,[...b,2.24],tone);
      k.tri([...a,2.24],[...b,2.24],drop,tone);
    }
  }
}
