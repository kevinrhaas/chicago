// SPDX-License-Identifier: GPL-3.0-or-later
// Ho-o-den on Wooded Island. Official Views plates 54 (west) and 55 (south).
// Each of the six registered quads bounds one roof, including its overhang.
export function drawJapan(record, datum, bottom, { light, strip, vertex, stair:flight }) {
  const cedar='#774b35', dark='#3c2820', beam='#523125', oak='#b18a64';
  const paper='#eddfc5', cream='#fff1ce', screen='#756d5f', deep='#261f1e';
  const ash='#a59b88', cap='#3c4954', trim='#c9b681', edge='#2a333c';
  const {abs,hypot}=Math;
  record.parts.forEach((part,index)=>{
    const end=index===0||index===3, core=index===1, link=index>3;
    // End ridges run east-west. Hall and passage ridges run north-south.
    const [c,d,a,b]=part.pts;
    const w=hypot(b[0]-a[0],b[1]-a[1])/2, d0=hypot(d[0]-a[0],d[1]-a[1])/2;
    const base=bottom-datum;
    function xy(x,z) {
      const f=.5+.5*x/w, g=.5+.5*z/d0;
      const at=k=>(a[k]*(1-f)+b[k]*f)*(1-g)+(d[k]*(1-f)+c[k]*f)*g;
      return [at(0),at(1)];
    }
    function point([x,y,z],color) { vertex(xy(x,z),datum+y,color); }
    function face(color,a,b,c,d) {
      point(a,color); point(b,color); point(c,color);
      if(d) {point(c,color); point(d,color); point(a,color);}
    }
    function wall(x,z,X,Z,l,h,tint) {
      strip(xy(x,z),xy(X,Z),datum+l,datum+h,tint);
    }
    function block(x,z,r,t,l,h,tint,top=tint) {
      const a=x-r,b=x+r,f=z-t,k=z+t;
      wall(a,f,b,f,l,h,tint);wall(b,f,b,k,l,h,tint);
      wall(b,k,a,k,l,h,tint);wall(a,k,a,f,l,h,tint);
      face(top,[a,h,f],[b,h,f],[b,h,k],[a,h,k]);
    }
    // Face coordinates u = screen-right and v = outward
    function frame(side,across) {
      return across
        ? (u,y,v)=>[side*v,y,side*u]
        : (u,y,v)=>[side*u,y,-side*v];
    }
    const H=index===2 ? 7.5 : part.height_m;
    const eave=link ? 3.24 : core ? 4.68 : index===2 ? 4.21 : 4.52;
    const lift=link?0:core ? .42:.44;
    const top=H-(link ? .12:end ? .27:.21);
    const tile=link?'#9ba29f':end?'#adb7b6':'#b7c1bf';
    const hip=link?0:core ? .32:.43;
    const gable=core ? .8 : .9;
    // The diagonal ends of the lower
    // hips follow a steeper curve than the middle of the eave.
    function extent(t,s) {
      if(link) return w;
      const limit=end?(s>0 ? .5:.68):gable;
      return w*(1-(1-limit)*Math.min(1,t/hip));
    }
    function rise(t,s) {
      return eave+(top-eave)*(.31*t+.69*t*t)+lift*s**4*(1-t)**4;
    }
    function roof(s,t,k) {
      return [s*extent(t,Math.sign(s)),rise(t,s),k*d0*(t-1)];
    }
    const rings=link?[0,.5,1]:light?[0,hip, .78,1]:[0,hip*.5,hip,(1+hip)*.5,.88,1];
    const n=link?1:light?3:6;
    function below([x,y,z],h) { return [x,y-h,z]; }
    function rim(p,q) {
      face(edge,below(p,.175),below(q,.175),q,p);
    }
    for(const s of [-1,1]) {
      // Main surfaces, shaded eave soffits, flared perimeter fascia.
      for(let j=1;j<rings.length;j++) {
        const t=rings[j-1],u=rings[j];
        for(let i=-n;i<n;i++) {
          const l=i*s/n,r=(i+1)*s/n;
          const p=roof(l,t,s),q=roof(r,t,s),a=roof(r,u,s),b=roof(l,u,s);
          face(tile,p,q,a,b);
          if(j===1) rim(p,q);
          if(link||t<hip) face(dark,below(p,.175),below(b,.175),below(a,.175),below(q,.175));
        }
      }
      if(link) {
        const p=roof(s,0,s),q=roof(s,0,-s),r=roof(s,1,s);
        face(cedar,below(p,.17),below(q,.17),r);
        continue;
      }
      const at=frame(s,true);
      // Side apron and triangular recessed timber gable.
      const u=d0*(1-hip), X=extent(hip,s), h=rise(hip,1);
      for(let i=-n;i<n;i++) {
        const l=i/n,r=(i+1)/n;
        const p=at(l*d0,eave+lift*l**4,w),q=at(r*d0,eave+lift*r**4,w);
        const a=at(r*u,rise(hip,r),X),b=at(l*u,rise(hip,l),X);
        if(light) {
          face(tile,p,q,a,b);
        } else {
          const v=(1-.5*hip)*d0;
          const mid=x=>at(x*v,rise(hip*.5,x),extent(hip*.5,s));
          face(tile,p,q,mid(r),mid(l));
          face(tile,mid(l),mid(r),a,b);
        }
        rim(p,q);
        face(dark,below(p,.175),below(b,.175),below(a,.175),below(q,.175));
        face(beam,at(l*u,h-.15,X-.09),at(r*u,h-.15,X-.09),at(r*u,h+.032,X-.09),at(l*u,h+.032,X-.09));
      }
      for(const k of [-1,1]) {
        for(let j=1;j<rings.length;j++) {
          const t=rings[j-1],v=rings[j];
          const p=roof(s,t,k),q=roof(s,v,k);
          // Raised tiled hips or bargeboards.
          const into=(p,r)=>[p[0]-s*r,p[1],p[2]];
          const a=below(p,-.078),b=below(q,-.078);
          if(k===s) {
            face(cap,a,b,into(b,.14),into(a,.14));
            face(edge,below(p,.13),below(q,.13),b,a);
          } else {
            face(cap,b,a,into(a,.14),into(b,.14));
            face(edge,below(q,.13),below(p,.13),a,b);
          }
          // Close the hip on the roof-facing side as well.
          if(t<hip) {
            const [l,r]=k===s?[a,b]:[b,a];
            face(edge,into(l,.14),into(r,.14),into(below(r,.17),.14),into(below(l,.17),.14));
            if(!t) {
              const [u,v]=k===s?[into(a,.14),a]:[a,into(a,.14)];
              face(cap,below(u,.17),below(v,.17),v,u);
            }
            continue;
          }
          const l=Math.min(p[2]*s,q[2]*s),r=Math.max(p[2]*s,q[2]*s);
          const height=x=>rise(1-abs(x)/d0,1);
          face(beam,at(l,h-.02,X-.06),at(r,h-.02,X-.06),at(r,height(r),X-.06),at(l,height(l),X-.06));
          face(dark,at(l,height(l)-.13,X),at(l,height(l)-.13,X-.17),at(r,height(r)-.13,X-.17),at(r,height(r)-.13,X));
          face(trim,at(l,height(l)-.198,X-.025),at(r,height(r)-.198,X-.025),at(r,height(r)-.133,X-.025),at(l,height(l)-.133,X-.025));
        }
      }
      if(!light) for(let j=-9;j<=9;j++) {
        const x=u*j/10,y=rise(1-abs(x)/d0,1)-.115;
        if(y>h+.04) face(cedar,at(x-.032,h+.04,X-.037),at(x+.032,h+.04,X-.037),at(x+.032,y,X-.037),at(x-.032,y,X-.037));
      }
      // Raised longitudinal seams visible against the water behind the hall.
      if(!light&&!end) for(let i=-Math.floor(w/.51);i<=Math.floor(w/.51);i++) {
        const x=i*.51;
        for(let j=1;j<rings.length;j++) {
          const t=rings[j-1],u=rings[j];
          const e=extent(t,Math.sign(x)),f=extent(u,Math.sign(x));
          if(abs(x)+.14>e) continue;
          // Keep the seams on the tessellated profile at the turned corners.
          function seam(x,t,r) {
            const a=abs(x/r)*n, i=Math.floor(a), b=a-i;
            const y=(1-b)*rise(t,i/n)+b*rise(t,(i+1)/n);
            return [x,y+.025,s*d0*(t-1)];
          }
          const a=x-.04*s,b=x+.04*s;
          const v=abs(x)+.14>f ? t+(u-t)*(e-abs(x)-.14)/(e-f) : u;
          const g=extent(v,Math.sign(x));
          face(cap,seam(a,t,e),seam(b,t,e),seam(b,v,g),seam(a,v,g));
        }
      }
    }
    const L=extent(1,-1),R=extent(1,1);
    block((R-L)/2,0,(R+L)/2,link ? .09:.132,top-.12,H-.028,cap,edge);
    if(!link) for(const x of [-L+.05,R-.05]) block(x,0,.124,.174,top-.16,H,edge,cap);

    // Stone pads, suspended wood floors and open-sided covered walks.
    const W=w-(link ? .001:.37),D=d0-(link ? .245:.37);
    const level=.91;
    if(core) {
      block(0,-.38,W,D-.38,.73,level,beam,oak);
      for(const s of [-1,1]) block(s*(W+1.49)/2,D-.38,(W-1.49)/2,.38,.73,level,beam,oak);
    } else {
      block(0,0,W,D,.73,level,beam,oak);
    }
    if(index===2) for(const s of [-1,1]) block(s*(W+.185),0,.185,.92,.73,level,beam,oak);
    if(end) block(0,(index===0?-1:1)*(D+.185),.92,.185,.73,level,beam,oak);
    const piles=link?5:Math.round(W/1.16);
    for(const s of [-1,1]) for(let i=0;i<=piles;i++) {
      const x=(W-.1)*(2*i/piles-1),z=s*(D-.11);
      if(core&&z>0&&abs(x)<1.63) continue;
      if(!light) block(x,z,.14,.14,base,.195,ash);
      block(x,z,.078,.078,light?base:.19,link?eave-.1:.74,dark);
      if(link&&!light) {
        block(x,z,.114,.114,2.78,3.08,cedar);
        block(x,z,.154,.19,3.055,3.142,beam);
      }
    }
    if(link) {
      for(const s of [-1,1]) {
        const z=s*(D-.11);
        block(0,z,W,.068,2.96,3.18,beam);
        for(const y of [1.15,1.68]) block(0,z,W,.061,y,y+.07,cedar);
        if(!light) for(let i=1;i<20;i+=2) block((i/10-1)*W,z,.034,.034,1.19,1.68,beam);
      }
      return;
    }

    // Plate 55. Low planting hides some of the southern veranda
    // supports. Confine it to the surveyed apron below the rail.
    if(index===3) {
      const front=-D-.173;
      const tones=['#486135','#6b783e','#556b34','#84904d'];
      for(let i=0;i<26;i++) {
        const x=(W-.27)*(2*i/25-1);
        const h=.5+.13*Math.sin(i*.88)+.094*Math.cos(i*1.37);
        const z=front+.027*Math.cos(i*4.17);
        const crown=[x,h,z+.069], rim=[x-.06,h*.54,z-.12];
        const count=light?6:10;
        const arch=k=>{
          const t=k*Math.PI/count;
          return [x+.29*Math.cos(t),h*(.47+.51*Math.sin(t)),z-.09*Math.sin(t)];
        };
        for(let k=0;k<count;k++) {
          const a=arch(k),b=arch(k+1);
          face(tones[(i+k)%4],rim,a,b);
          face(tones[(i+k+1)%4],b,a,crown);
        }
        const left=arch(count),right=arch(0),l=[left[0],base,z],r=[right[0],base,z];
        face(tones[0],l,r,rim);
        face(tones[2],l,rim,left);
        face(tones[2],rim,r,right);
        for(let j=0;j<(light?6:13);j++){
          const t=j*2.4+i;
          const sx=.257*Math.sin(t),sy=.064*Math.cos(t);
          const root=[x-.05,h*.52,z-.094], tip=[x+sx,h+.063+sy,z-.063+sy];
          const u=[x+sx*.61-.076,h*.79,z-.138];
          const v=[x+sx*.61+.076,h*.79,z-.138];
          face(tones[(i+j+1)%4],root,v,tip,u);
        }
      }
    }

    // Veranda rails break at the central east stair and covered passages.
    // Paper lights, shutter grid, exposed beams and rafter tails.
    for(const across of [false,true]) for(const side of [-1,1]) {
      const at=frame(side,across), half=across?D:W, reach=across?W:D;
      const post=(u,v,r,t,y,h,color,top=color)=>block(
        side*(across?v:u),side*(across?u:-v),across?t:r,across?r:t,y,h,color,top
      );
      const panel=(l,r,v,y,h,color)=>face(color,at(l,y,v),at(r,y,v),at(r,h,v),at(l,h,v));
      const wall=reach-(core&&!across&&side<0 ? 1.11 : .88),width=half-.88;
      const bays=end&&!across ? 6 : Math.max(2,Math.round(2*width/1.7));
      const step=2*width/bays;
      const stair=core&&!across&&side<0;
      const narrow=across&&!end, joined=end&&!across&&side===(index===0?1:-1);
      const opening=stair ? 1.49 : joined||narrow ? 1 : 0;
      if(!light) for(let i=0;i<=bays;i++){
        const x=width*(2*i/bays-1);
        if(stair&&abs(x)<1.49) continue;
        post(x,reach-.67,.057,.057,base,.737,dark);
      }
      if(stair) {
        const treads=Array.from({length:6},(_,i)=>[i*.19,level*(i+1)/6]);
        const front=reach+.369;
        for(const [z,h] of treads) post(0,front-z-.095,1.485,.095,base,h,cedar,oak);
        // A short landing in front of the shutter. The secondary hall
        // and the rails on either side of the opening remain closed.
        flight?.((x,z)=>xy(x,front-z),{left:-1.48,right:1.48,end:front-wall-.132,treads},index);
      }
      for(const s of [-1,1]) {
        // The lower central roof crosses the hall off-centre. Meet the
        // adjoining veranda rail at each return rather than running past it.
        let gap=opening;
        if(core&&across) gap=2.5;
        if(index===2&&!across) {
          const [p,,q]=record.parts[1].pts;
          const delta=(p[1]+q[1]-a[1]-c[1])*.5;
          gap=abs(p[1]-q[1])*.5-.48-s*side*delta;
        }
        const r=(half-gap)*.5;
        post(s*(r+gap),reach-.11,r,.046,1.52,1.59,cedar);
        if(!light) post(s*(r+gap),reach-.11,r,.037,1.13,1.185,beam);
        const count=light ? 2 : Math.max(2,Math.ceil((half-gap)/1.1));
        for(let j=0;j<count;j++) {
          const x=gap+.052+j*(half-gap-.16)/(count-1);
          post(s*x,reach-.11,.045,.045,level,1.65,beam);
          if(!light) post(s*x,reach-.11,.053,.053,1.65,1.705,trim);
        }
      }
      // The secondary roof runs through the central hall under its ridge.
      if(core&&across) {
        for(const s of [-1,1]) {
          const l=s<0?-width:1.68,r=s<0?-1.68:width;
          panel(l,r,wall,level,eave,paper);
          panel(l,r,wall+.014,eave-.85,eave-.74,beam);
          post((l+r)/2,wall+.06,.065,.076,level,eave,beam);
        }
        continue;
      }
      const south=index===3&&!across&&side>0;
      // Raised timber walk boards with visible joints and a lower
      // carrying beam in the south elevation of the end pavilion.
      if(south) {
        post(0,reach-.123,half,.079,.54,.72,beam);
        for(let i=0;i<5;i++) {
          const outer=reach-.164*i;
          face(i%2?oak:'#a97a55',at(-half,level+.008,outer),at(half,level+.008,outer),
            at(half,level+.008,outer-.157),at(-half,level+.008,outer-.157));
          panel(-half,half,outer,level,level+.008,beam);
        }
      }
      // Return the flared eave to the beam. With the turned hips
      // the roof itself rises above the head of the screen.
      if(end) {
        const inner=u=>at(u,eave-.215,wall+.04);
        const outer=u=>at(u,eave-.19+lift*(u/(half+.37))**4,reach+.313);
        const count=light?6:12;
        for(let i=0;i<count;i++) {
          const a=half*(2*i/count-1),b=half*(2*(i+1)/count-1);
          face(dark,inner(a),inner(b),outer(b),outer(a));
        }
      }
      const head=eave-(end ? .93 : .84);
      panel(-width,width,wall,level,eave,deep);
      panel(-width,width,wall+.011,head+.12,eave-.28,paper);
      panel(-width,width,wall+.017,head+.02,head+.13,beam);
      post(0,wall+.107,width+.12,.084,eave-.376,eave-.13,beam);
      for(let i=0;i<=bays;i++) {
        const x=-width+step*i;
        post(x,wall+.052,.065,.08,level,eave-.26,beam);
        if(!light) {
          post(x,wall+.17,.101,.204,eave-.582,eave-.436,cedar);
          post(x,wall+.17,.19,.215,eave-.436,eave-.38,beam);
        }
        if(i===bays) break;
        const l=x+.067,r=x+step-.067;
        if(stair&&abs((l+r)*.5)<1.1) continue;
        const blank=index===0&&across&&side<0;
        const lattice=!blank&&(across||stair||i===0||i===bays-1||(end&&(i===1||i===4)));
        panel(l,r,wall+.024,level+.1,head,lattice&&!south?screen:paper);
        panel(l,r,wall+.036,level+.04,level+.121,cedar);
        if(lattice && south) {
          // Dark lattice over pale panels. The central two bays stay
          // blank. Light detail keeps fewer, wider openings.
          const nx=light?8:14, ny=light?12:24;
          const start=level+.11, width=(r-l)/nx;
          for(let j=1;j<nx;j++) {
            const u=l+j*width, t=j*2===nx?.036:.136*width;
            panel(u-t,u+t,wall+.093,start,head,dark);
          }
          const step=(head-start)/ny;
          for(let j=1;j<ny;j++) {
            const y=start+step*j;
            panel(l,r,wall+.071,y-.165*step,y+.165*step,deep);
          }
          // Recess the paper against the raised lower and upper tracks.
          post((l+r)/2,wall+.062,(r-l)/2,.062,level+.04,start,cedar);
          post((l+r)/2,wall+.062,(r-l)/2,.062,head-.02,head+.085,beam);
        } else if(lattice) {
          const mid=(l+r)/2;
          panel(mid-.034,mid+.034,wall+.04,level+.1,head,dark);
          if(light) {
            panel(l,r,wall+.06,1.9,1.963,beam);
          } else {
            for(let j=1;j<8;j++) {
              const y=level+.1+(head-level-.1)*j/8;
              panel(l,r,wall+.042,y-.012,y+.012,cream);
            }
            for(let j=1;j<8;j+=2) {
              const u=l+(r-l)*j/8;
              panel(u-.011,u+.011,wall+.055,level+.115,head,paper);
            }
          }
        }
      }
      if(!light) {
        const count=Math.round(half/.21);
        for(let i=-count;i<=count;i++) {
          const x=i/count;
          const y=eave-.253+lift*(x*half/(half+.37))**4;
          panel(x*half-.059,x*half+.059,reach+.292,y,y+.091,oak);
          panel(x*half-.067,x*half+.067,reach+.28,y-.015,y+.126,dark);
        }
      }
    }
  });
}
