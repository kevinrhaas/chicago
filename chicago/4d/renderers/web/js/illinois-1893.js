// SPDX-License-Identifier: GPL-3.0-or-later
// The Illinois Building, from the lagoon and the southeast lawn.
// Dimensions follow Flinn, pp. 151–152. C. D. Arnold, view 72, supplies
// the east entrance, lantern, rib spacing and the south corner turrets.
export function drawIllinois(record, datum, bottom, {light, strip, vertex, slab}) {
  const [hall,west,,north,south,,rotunda,lantern]=record.parts;
  const [,nw,sw,se]=hall.pts;
  const W=Math.hypot(se[0]-sw[0],se[1]-sw[1]);
  const D=Math.hypot(nw[0]-sw[0],nw[1]-sw[1]);
  const base=bottom-datum, pi=Math.PI, signs=[-1,1];
  const wall=west.wall, cream=hall.wall, white='#fff6da', shade='#b99d7e', bronze='#af844b';
  const slate='#565654', dark='#282323', lead='#383e40', blue='#a3aba9', recess='#625144';
  const terrace=1.219, eave=hall.height_m, end=west.height_m, parapet=south.height_m;

  // Local x points east on the south face. Positive z goes behind it.
  // Rotate the construction frame for the other three elevations.
  let side=0;
  function xy(x,z) {
    const u=(side===0?x:side===1?W-z:side===2?W-x:z)/W;
    const v=(side===0?z:side===1?x:side===2?D-z:D-x)/D;
    return [sw[0]+u*(se[0]-sw[0])+v*(nw[0]-sw[0]),sw[1]+u*(se[1]-sw[1])+v*(nw[1]-sw[1])];
  }
  function put([x,z,y],tint) { vertex(xy(x,z),datum+y,tint); }
  function face(tint,p,q,r,s) {
    put(p,tint); put(q,tint); put(r,tint);
    if (s) { put(p,tint); put(r,tint); put(s,tint); }
  }
  function panel(l,r,z,y,h,tint) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,tint);
  }
  function shell(pts,y,h,tint,cover=tint) {
    pts.forEach((p,i)=>strip(p,pts[(i+1)%pts.length],datum+y,datum+h,tint));
    if (cover) slab(pts,datum+h,cover);
  }
  function block(l,r,f,t,y,h,tint,cover) {
    shell([xy(l,f),xy(r,f),xy(r,t),xy(l,t)],y,h,tint,cover);
    if (y>.01) face(tint,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  function glass(l,r,z,y,h,door=false,tint=blue) {
    const u=(door?113:1)/256,v=u+109/256;
    const p=xy(l,z), q=xy(r,z);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+y,tint,v,0);vertex(q,datum+h,tint,v,1);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+h,tint,v,1);vertex(p,datum+h,tint,u,1);
  }
  function ring(x,z,r,n) {
    const row=[];
    for (let i=0;i<n;i++) {
      const theta=(2*i+1)*pi/n;
      row.push(xy(x+r*Math.cos(theta),z+r*Math.sin(theta)));
    }
    return row;
  }
  function profile(x,z,n,courses,cap=false) {
    let row;
    courses.forEach(([h,r,color],k)=>{
      const next=ring(x,z,r,n);
      if (row) for (let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(row[i],row[j],datum+courses[k-1][0],datum+h,color,next[j],next[i]);
      }
      row=next;
    });
    if (cap) slab(row,datum+courses.at(-1)[0],cap);
  }

  function arch(x,z,r,y,spring,depth,trim,door=false) {
    const m=light?(r<.9?3:5):(r<.9?5:9);
    // A recessed fanlight, keystone and projecting archivolt.
    const point=(i,w,f)=>[x+Math.cos(i*pi/m)*w,f,spring+Math.sin(i*pi/m)*w];
    glass(x-r,x+r,z+depth,y,spring,door,door?'#805a42':'#676c69');
    for(const s of signs) {
      const u=x+s*r;
      strip(xy(u,s<0?z:z+depth),xy(u,s<0?z+depth:z),datum+y,datum+spring,shade);
      panel(s<0?u-trim:u,s<0?u:u+trim,z,y,spring,wall);
      if(!light) panel(u-trim*1.48,u+trim*1.48,z-.05,spring-.14,spring+.12,white);
    }
    for(let i=0;i<m;i++) {
      const p=point(i,r,z), q=point(i+1,r,z);
      const a=point(i,r,z+depth), b=point(i+1,r,z+depth);
      face(dark,[x,z+depth,spring],a,b);
      face(shade,p,q,b,a);
      face(i===(m-1)/2?cream:white,q,p,point(i,r+trim,z),point(i+1,r+trim,z));
      if(!light) face(shade,point(i+1,r+trim,z+.02),point(i,r+trim,z+.02),
        point(i,r+trim+.084,z+.02),point(i+1,r+trim+.084,z+.02));
    }
  }
  function courses(l,r,z,high,low=terrace) {
    if (light) return;
    for(let h=low+.5;h<high;h+=.49) panel(l,r,z,h-.055,h,shade);
  }
  function sill(l,r,z,h) {
    block(l,r,z,z+.85,h-.2,h+.19,wall,white);
    panel(l,r,z+.16,h-.38,h-.19,shade);
  }
  function gable(x,z,w,h,top) {
    face(cream,[x-w,z,h],[x+w,z,h],[x,z,top]);
    face(shade,[x-w*.82,z-.065,h+.26],[x+w*.82,z-.065,h+.26],[x,z-.065,top-.53]);
    face(wall,[x-w*.63,z-.094,h+.42],[x+w*.63,z-.094,h+.42],[x,z-.094,top-.93]);
    for(const s of signs) {
      const l=s<0?x-w:x, r=s<0?x:x+w;
      const a=s<0?h:top,b=s<0?top:h;
      face(white,[l,z-.17,a],[r,z-.17,b],[r,z-.17,b+.23],[l,z-.17,a+.23]);
    }
    sill(x-w,x+w,z-.18,h);
  }

  // The terrace follows the actual mapped polygons. In particular, the
  // northeast cutback reaches the roof, leaving the pond edge clear.
  for(const part of [hall,north,south]) shell(part.pts,base,part===north?terrace-.018:terrace,shade,cream);
  const outline=[[.89,.96],[W-.89,.96],[W-.89,34.55],[117.8,D-.96],[.89,D-.96]];
  const plan=pts=>pts.map(p=>xy(...p));
  shell(plan(outline),terrace-.03,eave,cream,slate);
  shell(plan(outline.map(([x,z])=>[x+(x<68?-.41:.41),z+(z<20?-.39:.39)])),eave-.52,eave,wall,slate);
  const belt=[[2.15,4.45],[W-2.15,4.45],[W-2.15,34.1],[118.99,D-4.45],[2.15,D-4.45]];
  shell(plan(belt),eave-.07,end+.39,wall,slate);
  // A glazed monitor runs behind the small round-headed clerestory.
  const mid=24.45, half=10.71;
  block(.81,W-.81,mid-half,mid+half,terrace,19.2,cream,slate);
  for (const s of signs) {
    const z=mid+s*half;
    const l=s<0?.75:W-.75,r=s<0?W-.75:.75;
    face(slate,[l,z,19.2],[r,z,19.2],[r,mid,22.73],[l,mid,22.73]);
    for(let j=0;j<18;j++){
      const u=l+(j+.19)*(r-l)/18, v=l+(j+.82)*(r-l)/18;
      face(blue,[u,z-s*2.7,20.15],[v,z-s*2.7,20.15],[v,mid+s*.9,22.53],[u,mid+s*.9,22.53]);
      if(!light) for(let k=0;k<4;k++) {
        const a=u+(v-u)*k/4;
        face(lead,[a,z-s*2.7,20.19],[a-s*.12,z-s*2.7,20.19],
          [a-s*.12,mid+s*.9,22.57],[a,mid+s*.9,22.57]);
      }
    }
  }

  for (side of [0,2]) {
    const front=side===0, start=front?1.6:W-117.54;
    const stop=front?50.99:W-80;
    const ranges=[[start,stop],[front?87.16:W-56.12,W-1.6]];
    for(const [l,r] of ranges){
      const n=Math.round((r-l)/6.45), w=(r-l)/n;
      for(let i=0;i<n;i++){
        const x=l+(i+.5)*w;
        arch(x,.34,w*.374,terrace+.68,8.06,.52,.32);
        panel(x-w*.4,x+w*.4,.29,7.81,8.14,wall);
        if(!light) {
          panel(x-.12,x+.12,.68,terrace+.62,8.11,cream);
          panel(x-w*.37,x+w*.37,.61,6.27,6.55,wall);
          panel(x-w*.5,x-w*.453,.58,terrace,8.03,shade);
        }
      }
      sill(l,r,.20,2.07);
      sill(l,r,.19,12.63);
      const count=Math.round((r-l)/2.14);
      for(let i=0;i<count;i++){
        const x=l+(i+.5)*(r-l)/count;
        if(front||x>W-117) arch(x,4.08,.59,14.47,15.42,.31,.13);
      }
      panel(l,r,4.02,16.29,16.57,white);
    }
  }
  for (side of [1,3]) {
    const x=side===1?mid:D-mid, w=half;
    // Paired stepped surrounds of the terminal arches and deep pediments.
    gable(x,.51,w+.11,19.18,22.73);
    arch(x,.18,6.9,terrace,8.6,.21,.54,true);
    panel(x-6.89,x+6.89,.12,7.93,8.68,wall);
    if(!light) {
      for(let j=-2;j<=2;j++) panel(x+2.75*j-.18,x+2.75*j+.18,.15,terrace,8.44,wall);
      for(let j=1;j<12;j++) {
        const p=k=>[x+6.81*Math.cos(pi*k/12),.24,8.6+6.81*Math.sin(pi*k/12)];
        face(shade,[x,.24,8.6],p(j-.04),p(j+.04));
      }
    }
    for(const s of signs){
      arch(x+s*8.90,.25,1.43,terrace+.11,8.83,.44,.25);
      const u=x+s*8.11;
      panel(u-.38,u+.38,.37,terrace,8.29,white);
    }
    const count=light?10:20;
    for(let j=0;j<count;j++) {
      const at=(i,r)=>[x+r*Math.cos(pi*i/count),.29,8.6+r*Math.sin(pi*i/count)];
      face(shade,at(j+1,7.64),at(j,7.64),at(j,7.91),at(j+1,7.91));
      face(white,at(j+1,7.95),at(j,7.95),at(j,8.17),at(j+1,8.17));
    }
    // Oculi on the returns are visible in the lagoon views.
    for (const i of side===1?[0,1,2]:[0,1,2,3,4,5]) {
      const u=i<3?5.83+3*i:D-5.83-3*(i-3);
      const m=light?6:10;
      const oval=(j,r)=>[u+1.12*r*Math.cos(j*2*pi/m),1.87,15.49+.68*r*Math.sin(j*2*pi/m)];
      for(let j=0;j<m;j++) {
        face(dark,[u,1.87,15.49],oval(j,1),oval(j+1,1));
        face(shade,oval(j+1,1),oval(j,1),oval(j,1.26),oval(j+1,1.26));
      }
    }
    for (const i of side===1?[0,1]:[0,1,2,3,4,5,6,7]) {
      const u=4.11+6.11*i;
      if (Math.abs(u-x)<w)continue;
      arch(u,.26,2.35,terrace+.63,8.21,.56,.32);
    }
  }
  // Continue the window rhythm across the diagonal land-mask cut.
  side=0;
  const cut=t=>xy(W-.78-18.95*t,34.74+14.65*t);
  for(let j=0;j<4;j++){
    const u=(j+.16)/4,v=(j+.84)/4;
    strip(cut(u),cut(v),datum+2.13,datum+8.1,recess);
    const m=light?5:9;
    for(let k=0;k<m;k++) {
      const curve=i=>cut((u+v)/2-(v-u)*Math.cos(i*pi/m)/2);
      vertex(cut((u+v)/2),datum+8.1,dark);
      for(const i of [k+1,k])vertex(curve(i),datum+8.1+2.09*Math.sin(i*pi/m),dark);
    }
    strip(cut(u-.01),cut(v+.01),datum+7.86,datum+8.10,wall);
  }
  strip(cut(0),cut(1),datum+12.3,datum+12.72,white);
  // The three recessed doors and triple windows align with three
  // semicircular openings. The projecting turrets have shallow cupolas.
  side=0;
  const axis=69.39;
  block(52.43,86.35,-19.25,1.01,terrace-.11,parapet,cream,slate);
  for (const [h,top,tint] of [[8.22,8.58,white],[13.7,14.19,wall],[19.5,20.33,shade],[21.59,parapet,white]]) {
    block(51.94,86.88,-19.59,.91,h,top,tint);
  }
  courses(52.43,86.35,-19.29,13.69);
  for(let j=-1;j<=1;j++) {
    const x=axis+j*6.86;
    arch(x,-20.33,2.19,terrace,5.55,.94,.47,true);
    if(!light) {
      for(const s of signs) {
        const u=x+s*2.96;
        panel(u-.21,u+.21,-19.51,8.53,13.62,wall);
        panel(u-.34,u+.34,-19.61,10.88,11.32,white);
      }
    }
    arch(x,-19.84,2.72,14.18,14.52,.49,.38);
    for(let i=-1;i<=1;i++) {
      const u=x+i*1.53;
      glass(u-.57,u+.57,-19.43,8.65,13.11,false,'#4d4b48');
      if(!light) panel(u-.78,u-.62,-19.51,8.65,13.12,white);
    }
    sill(x-2.46,x+2.46,-20.03,13.28);
  }
  for(let i=0;i<5;i++)
    block(58.56+i*.12,81.3-i*.12,-21.23+i*.33,-19.16,terrace+i*.119,terrace+(i+1)*.119,cream,wall);
  function turret(x,z) {
    block(x-3.18,x+3.18,z-3.11,z+3.11,terrace,21.96,wall);
    block(x-3.39,x+3.39,z-3.34,z+3.34,13.16,13.82,cream);
    block(x-3.53,x+3.53,z-3.51,z+3.51,21.58,22.19,wall);
    const u=x,v=z;
    for(side of [0,1,3]){
      const center=side===0?u:side===1?v:D-v;
      const f=(side===0?v:side===1?W-u:u)-(side===0?3.24:3.18);
      courses(center-3.08,center+3.08,f-.021,13.21);
      for(const h of [2.9,9.1])glass(center-.88,center+.88,f-.06,h,h+3.26,false,'#6b6255');
      arch(center,f-.27,1.11,14.5,18.22,.25,.29);
      if(!light) {
        gable(center,f-.10,2.23,19.81,21.37);
        for(const s of signs) {
          const x0=center+s*2.54;
          panel(x0-.26,x0+.26,f-.08,13.76,21.59,white);
          panel(x0-.36,x0+.36,f-.11,20.78,21.21,shade);
        }
      }
    }
    side=0;
    profile(x,z,light?8:14,[[22.1,3.05],[22.91,3.41,cream],[23.19,3.49,white],
      [23.42,3.2,lead],[25.27,2.48,slate],[26.01,1.95,slate],[26.64,.67,lead],
      [26.83,.76,cream],[27.21,.24,shade],[28.01,.66,bronze],[28.42,.43,shade]],bronze);
  }
  // Staffs are bare here, as in Arnold. Keep them below the corner urns.
  for(let i=0;i<5;i++) {
    const x=axis+(i-2)*4.73;
    profile(x,-18.31,4,[[21.6,.22],[22.36,.19,white],[22.67,.085,bronze],[27.18,.061,lead]]);
  }
  for(let i=0;i<3;i++){
    for(const x of [52.39,86.45])profile(x,-12.34+5.17*i,4,[[21.67,.11],[26.61,.064,lead]]);
    for(const x of [12.6+14.47*i,W-12.6-14.47*i])profile(x,1.08,4,[[13.87,.094],[20.61,.056,lead]]);
  }
  turret(55.39,-17.57);
  turret(83.39,-17.57);
  for(side of [1,3]){
    const f=side===1?W-86.35:52.43;
    for(const j of [-10,-4]){
      const x=side===1?j:D-j;
      arch(x,f-.17,2.15,14.24,14.49,.12,.31);
      for(const s of signs) {
        glass(x+s*.81-.53,x+s*.81+.53,f-.08,8.85,13.16);
        glass(x+s*.81-.53,x+s*.81+.53,f-.09,2.74,6.24);
      }
    }
    courses(side===1?-14:D,side===1?0:D+14,f-.04,13.16);
  }
  side=0;
  for(let j=-10;j<=10;j++){
    const u=axis+j*.94;
    panel(u-.13,u+.13,-19.63,20.36,21.64,white);
    if(!light) panel(u-.20,u+.20,-19.66,20.85,21.11,cream);
  }
  for (const s of signs) {
    const l=s<0?52.43:axis,r=s<0?axis:86.37;
    const a=s<0?parapet:23.77,b=s<0?23.77:parapet;
    face(slate,[l,-16.7,a],[r,-16.7,b],[r,16.9,b],[l,16.9,a]);
    face(shade,[l,-16.7,parapet],[r,-16.7,parapet],[axis,-16.7,23.77]);
  }
  side=2;
  const back=W-68.2;
  block(back-11.62,back+11.62,-12.7,1,terrace,15,wall,slate);
  for(let j=-1;j<=1;j++)arch(back+j*6.41,-13.38,2.38,terrace,8.35,.54,.42,true);
  gable(back,-13.06,11.72,14.87,18.54);
  for(const s of signs) {
    const l=s<0?back-11.72:back, r=s<0?back:back+11.72;
    const a=s<0?14.91:18.59,b=s<0?18.59:14.91;
    face(slate,[l,-13.03,a],[r,-13.03,b],[r,3,b],[l,3,a]);
  }

  // Flinn gives 72 ft across the dome proper and the 80 ft lookout,
  // 175 ft lantern and 200 ft total. Arnold shows paired columns and
  // radial metal ribs returning in a much smaller glazed crown.
  side=0;
  const x=69.09,z=24.22, lookout=24.384, cap=rotunda.height_m, top=lantern.height_m;
  const stations=16, n=light?16:32;
  const polar=(a,r)=>[x+r*Math.cos(a),z+r*Math.sin(a)];
  const at=(a,r,h)=>[...polar(a,r),h];
  const ribs=light?
    [[39.42,10.98],[43.94,10.79],[48.08,10.02],[50.12,8.82],
      [50.52,8.92],[50.74,7.96],[52.49,5.21],[cap,2.02]]:
    [[39.42,10.98],[42.14,10.97],[44.13,10.82],[46.53,10.47],[48.16,9.93],
      [50.11,8.82],[50.43,8.93],[50.81,7.91],[52.45,5.48],[cap,2.02]];
  profile(x,z,n,[[17.46,13.32],[lookout-.45,13.32,wall],[lookout,13.56,white],
    [lookout+.24,13.17,shade],[26.22,12.01,slate],[26.48,11.84,lead],
    [26.85,10.96,wall],[27.04,11.28,white],[29.81,10.75,cream],[30.12,11.37,shade],
    [30.53,11.41,white],[30.82,10.06,wall],[37.88,10.06,dark],
    [38.17,11.31,shade],[38.72,11.56,white],[39.26,11.84,wall],[39.44,10.98,lead],
    ...ribs.slice(1).map(([h,r])=>[h,r,h>50.6?blue:h>50.2?lead:slate])]);
  for(let i=0;i<stations;i++) {
    const a=i*2*pi/stations;
    const b=a+pi/stations;
    const p=(d,h)=>at(b+d,10.23,h);
    face(recess,p(-.123,31),p(.123,31),p(.123,36.2),p(-.123,36.2));
    if(!light) {
      const l=xy(...polar(b-.084,10.3)),r=xy(...polar(b+.084,10.3));
      strip(l,r,datum+31.44,datum+35.79,blue);
      for(const h of [32.21,33.49,34.56,35.74]) strip(l,r,datum+h,datum+h+.11,shade);
    }
    for (const delta of light?[0]:[-.045,.045]) {
      const [u,v]=polar(a+delta,10.57);
      profile(u,v,light?4:6,light?[[30.54,.62],[38.13,.57,wall]]:
        [[30.54,.46],[31.09,.45,white],[31.24,.32,cream],[37.2,.28,wall],
          [37.87,.5,cream],[38.1,.45,white]]);
    }
    for (let j=1;j<ribs.length;j++) {
      const [lo,r]=ribs[j-1], [hi,s]=ribs[j];
      const color=hi>50.8?lead:hi>44.1?shade:lead;
      const edge=(ang,rad,h)=>at(a+ang,rad+.09,h);
      face(color,edge(-.021,r,lo),edge(.021,r,lo),edge(.021,s,hi),edge(-.021,s,hi));
    }
    if(!light) {
      for(const h of [27.43,28.35,29.22]) {
        const a0=(c,k)=>at(b+c,11.14,k);
        face(shade,a0(-.19,h),a0(0,h),a0(0,h+.077),a0(-.19,h+.077));
        face(shade,a0(0,h),a0(.19,h),a0(.19,h+.077),a0(0,h+.077));
      }
      for (let j=0;j<5;j++) {
        const arc=(k,r)=>at(b+.106*r*Math.cos(pi*k/5),10.36,35.97+1.08*r*Math.sin(pi*k/5));
        face(cream,arc(j+1,1),arc(j,1),arc(j,1.17),arc(j+1,1.17));
      }
      profile(...polar(a,11.02),5,[[41.06,.22],[41.55,.35,bronze],[42.51,.18,lead],[42.83,.27,shade]]);
    }
    const u=(angle,h)=>at(b+angle,11.06,h);
    face(cream,u(0,40.02),u(.038,40.61),u(0,41.02),u(-.038,40.61));
    if(!light) {
      for(const [h,r] of [[41.24,11.05],[43.56,10.96],[48.87,9.73]]) {
        const v=(angle,y)=>at(a+angle,r,y);
        for(const t of [0,pi/stations])face(lead,v(t,h),v(t+pi/stations,h),v(t+pi/stations,h+.16),v(t,h+.16));
      }
    }
  }
  profile(x,z,light?8:16,[[cap-.14,2.22],[cap+.25,2.27,lead],[cap+.46,1.73,cream],
    [57.56,1.73,dark],[57.83,2.19,bronze],[58.18,2.24,lead],[59.71,1.42,slate],
    [60.33,.47,lead],[top,.16,bronze]],bronze);
  for(let i=0;i<8;i++) {
    const a=i*pi/4;
    profile(...polar(a,1.79),4,[[cap+.35,.18],[57.69,.18,shade]]);
  }
  // The flagstaff above the lantern appears bare in the lawn photograph.
  profile(x,z,5,[[top-.18,.102],[top+9.48,.068,lead]],bronze);
}
