// SPDX-License-Identifier: GPL-3.0-or-later
// Ho-o-den on Wooded Island. Official Views plates 54 (west) and 55 (south).
// Arnold’s east front in Okakura, The Hō-ō-den (1893), frontispiece,
// also in Shepp p. 243. See 1893/JAPAN-VIEWS.md for proportions and limits.
// Each of the six registered quads bounds one roof, including its overhang.
export function drawJapan(record, datum, bottom, { light, strip, vertex, stair:flight }) {
  const cedar='#774b35', dark='#3c2820', beam='#523125', oak='#b18a64';
  const paper='#eddfc5', cream='#fff1ce', screen='#756d5f', deep='#261f1e';
  const ash='#a59b88', cap='#827361', trim='#c9b681', edge='#343c3c';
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
    // Okakura p. 40 specifies sheet copper throughout. These swatches
    // use the fair's metal finish. The folds vary between the roofs.
    const copper='#b2b5a9', fold='#514334';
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
    // The three east gables have a pale pendant cut to a stepped,
    // lobed lower edge. The photographs do not resolve its carving.
    function pendant(at,y,v,r) {
      const outline=[[-1,.19],[-.82,-.13],[-.46,-.08],[-.24,-.36],[0,-.43],
        [.24,-.36],[.46,-.08],[.82,-.13],[1,.19]];
      const point=([u,h],d)=>at(u*r,y+h*r,v+d);
      for(let i=1;i<outline.length;i++) {
        const a=outline[i-1],b=outline[i];
        face(trim,point(a,0),point(b,0),at(0,y+.19*r,v));
        face(cedar,point(a,-.155),point(b,-.155),point(b,0),point(a,0));
      }
      const left=outline[0],right=outline.at(-1);
      face(oak,point(left,0),point(right,0),point(right,-.155),point(left,-.155));
    }
    // Low, scalloped fittings cap the three east ridge ends in Arnold.
    function ridgeEnd(at,y,v) {
      const outline=[[-.19,-.13],[.19,-.13],[.224,.034],[.136,.065],
        [.064,.16],[-.064,.16],[-.136,.065],[-.224,.034]];
      const point=([u,h],d)=>at(u,y+h,v+d);
      const center=at(0,y,v+.068);
      for(let i=0;i<outline.length;i++) {
        const a=outline[i],b=outline[(i+1)%outline.length];
        face(cap,point(a,0),point(b,0),center);
        face(fold,point(a,-.12),point(b,-.12),point(b,0),point(a,0));
        face(edge,point(b,-.12),point(a,-.12),at(0,y,v-.12));
      }
    }
    function standingSeam(a,b,c,d,atEdge) {
      face(fold,a,b,c,d);
      for(const [p,q] of [[a,d],[c,b]]) {
        face(cap,p,q,below(q,.066),below(p,.066));
      }
      if(atEdge) face(fold,below(a,.066),below(b,.066),b,a);
    }

    // A third gable projects partway down the east pitch above the
    // stair. Its shoulders span about 320/765 of the eave in Shepp.
    // Run the two cheeks back into the taller roof at the valley.
    if(core) {
      const at=frame(-1,false), span=w*.418, front=d0*.72;
      const height=u=>5.57+3.19*(1-abs(u)/span)**1.2;
      const steps=light?4:9;
      for(let i=-steps;i<steps;i++) {
        const l=i*span/steps,r=(i+1)*span/steps;
        const a=height(l),b=height(r);
        const band=(u,y,d)=>at(u,height(u)+y,front+d);
        face(copper,band(l,0,.24),band(r,0,.24),band(r,0,-front+.31),band(l,0,-front+.31));
        face(beam,at(l,5.12,front),at(r,5.12,front),at(r,b,front),at(l,a,front));
        // A shaded soffit, projecting verge and two folded lips.
        face(dark,band(l,-.27,0),band(r,-.27,0),band(r,-.27,.24),band(l,-.27,.24));
        face(cap,band(l,-.27,.24),band(r,-.27,.24),band(r,.054,.24),band(l,.054,.24));
        face(copper,band(l,.054,.24),band(r,.054,.24),band(r,.054,.11),band(l,.054,.11));
        face(edge,band(l,.054,.11),band(r,.054,.11),band(r,0,.11),band(l,0,.11));
        for(const h of [-.226,-.06]) {
          face(copper,band(l,h,.26),band(r,h,.26),band(r,h+.053,.26),band(l,h+.053,.26));
          face(fold,band(l,h,.24),band(r,h,.24),band(r,h,.26),band(l,h,.26));
        }
      }
      if(!light) for(let j=-17;j<=17;j++) {
        const u=j*span/19;
        block(u,front+.024,.027,.026,5.51,height(u)-.22,cedar);
      }
      block(0,front*.5+.13,.114,front*.5+.185,8.54,8.89,cap,copper);
      ridgeEnd(at,8.79,front+.376);
      block(0,front+.078,span,.083,5.46,5.61,beam,oak);
      pendant(at,7.72,front+.14,.53);
    }
    for(const s of [-1,1]) {
      // Main surfaces, shaded eave soffits, flared perimeter fascia.
      for(let j=1;j<rings.length;j++) {
        const t=rings[j-1],u=rings[j];
        for(let i=-n;i<n;i++) {
          const l=i*s/n,r=(i+1)*s/n;
          const p=roof(l,t,s),q=roof(r,t,s),a=roof(r,u,s),b=roof(l,u,s);
          face(copper,p,q,a,b);
          if(j===1) rim(p,q);
          if(link||t<hip) face(dark,below(p,.175),below(b,.175),below(a,.175),below(q,.175));
        }
      }
      if(link) {
        const p=roof(s,0,s),q=roof(s,0,-s),r=roof(s,1,s);
        face(cedar,below(p,.17),below(q,.17),r);
        // Standing seams continue over the two low covered walks.
        const seams=Math.round(2*w/.34);
        for(let i=1;i<seams;i++) {
          const x=2*i/seams-1;
          const at=(dx,t)=>below(roof(s*(x+dx/w),t,s),-.024);
          for(const t of [0,.5]) standingSeam(at(-.023,t),at(.023,t),at(.023,t+.5),at(-.023,t+.5),!t);
        }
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
          face(copper,p,q,a,b);
        } else {
          const v=(1-.5*hip)*d0;
          const mid=x=>at(x*v,rise(hip*.5,x),extent(hip*.5,s));
          face(copper,p,q,mid(r),mid(l));
          face(copper,mid(l),mid(r),a,b);
        }
        rim(p,q);
        face(dark,below(p,.175),below(b,.175),below(a,.175),below(q,.175));
        face(beam,at(l*u,h-.15,X-.09),at(r*u,h-.15,X-.09),at(r*u,h+.032,X-.09),at(l*u,h+.032,X-.09));
      }
      for(const k of [-1,1]) {
        for(let j=1;j<rings.length;j++) {
          const t=rings[j-1],v=rings[j];
          const p=roof(s,t,k),q=roof(s,v,k);
          // Raised hip folds and gable bargeboards.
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
      if(end&&s>0) pendant(at,top-.94,X+.058,.42);
      // Plate 54 shows a pair of substantial ribs on each pitch,
      // just inside the gable verges. Keep their sides in shadow.
      if(!end) for(const k of [-1,1]) {
        const x=k*(extent(1,k)-.425);
        for(let j=1;j<rings.length;j++) {
          const t=rings[j-1],v=rings[j];
          if(t<hip) continue;
          const rib=(u,r,dy)=>[x+s*r,rise(u,x/extent(u,k))+dy,s*d0*(u-1)];
          face(copper,rib(t,-.135,.197),rib(t,.135,.197),rib(v,.135,.197),rib(v,-.135,.197));
          for(const r of [-.135,.135]) {
            const [a,b]=r<0?[v,t]:[t,v];
            face(fold,rib(a,r,-.05),rib(b,r,-.05),rib(b,r,.197),rib(a,r,.197));
          }
          if(t===hip) face(edge,rib(t,-.135,-.05),rib(t,.135,-.05),rib(t,.135,.197),rib(t,-.135,.197));
        }
      }
      // Roughly 25 fine standing seams between the ribs. Stop at the
      // hips rather than spreading the seams as the eave widens.
      if(!end) {
        const pitch=(extent(1,1)-.425)/13;
        const last=Math.floor((w-.17)/pitch);
        for(let i=-last;i<=last;i++) {
          if(abs(i)===13) continue;
          const x=i*pitch;
          for(let j=1;j<rings.length;j++) {
            const t=rings[j-1],u=rings[j];
            const e=extent(t,Math.sign(x)),f=extent(u,Math.sign(x));
            if(abs(x)+.14>e) continue;
            function seam(x,t,r) {
              const a=abs(x/r)*n, i=Math.floor(a), b=a-i;
              const y=(1-b)*rise(t,i/n)+b*rise(t,(i+1)/n);
              return [x,y+.034,s*d0*(t-1)];
            }
            const v=abs(x)+.14>f ? t+(u-t)*(e-abs(x)-.14)/(e-f) : u;
            const g=extent(v,Math.sign(x));
            const a=x-.029*s,b=x+.029*s;
            standingSeam(seam(a,t,e),seam(b,t,e),seam(b,v,g),seam(a,v,g),!t);
          }
        }
      }
    }
    const L=extent(1,-1),R=extent(1,1);
    block((R-L)/2,0,(R+L)/2,link ? .09:.132,top-.12,H-.028,cap,edge);
    if(!link) {
      // Thin pale lip above a dark shadow line along each ridge.
      block((R-L)/2,0,(R+L)/2+.056,.186,H-.09,H-.022,fold,copper);
      block(-L+.05,0,.124,.174,top-.16,H,edge,cap);
      if(end) ridgeEnd(frame(1,true),H-.16,R+.135);
      else block(R-.05,0,.124,.174,top-.16,H,edge,cap);
    }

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
        if(!light) {
          // Exposed rafter ends under the dark fascia of the passage.
          const count=Math.round(2*W/.38);
          for(let j=0;j<count;j++) {
            const x=(2*(j+.5)/count-1)*W;
            block(x,s*(d0-.185),.047,.177,eave-.276,eave-.143,cedar,oak);
          }
        }
        for(const y of [1.15,1.68]) block(0,z,W,.061,y,y+.07,cedar);
        if(!light) for(let i=1;i<20;i+=2) block((i/10-1)*W,z,.034,.034,1.19,1.68,beam);
      }
      return;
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
      const apron=index===3&&side>0, south=apron&&!across;
      // Plate 55. Low, uneven planting turns the south wing corner.
      // Keep the stems inside the .37 m apron and clear of the deck.
      if(apron) {
        const shade='#324329', leaves=['#4a5d32','#576737','#647941','#7c8847'];
        const count=south?27:15;
        for(let i=0;i<count;i++) {
          const t=i+(south?0:31);
          // One extra plant at the outside corner joins the two rows.
          const x=south&&i===26 ? half+.07 : (half-.27)*(2*i/(south?25:14)-1);
          const z=reach+.18+.021*Math.cos(4.17*t);
          const h=.53+.145*Math.sin(t*.88)+.087*Math.cos(t*1.37);
          const centre=at(x,h*.88,z);
          const sides=light?4:7;
          // Dark, continuous bases. Let the upper crowns separate.
          const ring=(j,low)=>{
            const a=j*2*Math.PI/sides;
            const r=low ? .27:.219+.042*Math.sin(t+a*2);
            const y=low?base:h*(.51+.11*Math.sin(a+t*2.3));
            return at(x+r*Math.cos(a),y,z+.12*Math.sin(a));
          };
          for(let j=0;j<sides;j++) {
            const a=ring(j,false),b=ring(j+1,false);
            face(shade,ring(j+1,true),ring(j,true),a,b);
            face(leaves[(i+j)%3],b,a,centre);
          }
          // Fold each spray down its midrib. The shorter ones break
          // the front silhouette while the taller tips catch light.
          for(let j=0;j<(light?5:12);j++) {
            const a=j*2.4+t;
            const dx=.257*Math.sin(a),dz=.15*Math.cos(a);
            const y=h*(.84+.16*Math.sin(a*3.1));
            const root=at(x,h*.52,z+.04),tip=at(x+dx,y,z+dz);
            const lobe=s=>at(x+.69*dx+s*.068*Math.cos(a),.74*y,
              z+.69*dz-s*.044*Math.sin(a));
            face(leaves[(i+j)%3],root,lobe(1),tip);
            face(leaves[1+(i+j)%3],root,tip,lobe(-1));
          }
        }
        // The open underside shows short, angled timber braces.
        // Connect them to the pile heads, below the carrying beam.
        // Butt the east return against the inside of the south beam.
        const inset=across ? .101 : 0;
        post(inset,reach-.123,half-inset,.079,.54,.72,beam);
        const spans=across?3:piles;
        for(let j=0;j<=spans;j++) {
          const x=(half-.1)*(2*j/spans-1);
          if(across&&j&&j<spans) post(x,reach-.11,.078,.078,base,.74,dark);
          for(const sign of [-1,1]) {
            if((j===0&&sign<0)||(j===spans&&sign>0)) continue;
            const brace=(u,y,v)=>at(x+sign*u,y,reach-.11+v);
            const plank=(tone,a,b,c,d)=>sign>0?face(tone,a,b,c,d):face(tone,d,c,b,a);
            const a=brace(.066,.238,.051),b=brace(.44,.54,.051);
            plank(cedar,a,b,brace(.316,.54,.051),brace(.066,.338,.051));
            if(!light) {
              plank(dark,a,brace(.066,.238,-.051),brace(.44,.54,-.051),b);
              plank(beam,brace(.066,.238,-.051),brace(.066,.338,-.051),
                brace(.316,.54,-.051),brace(.44,.54,-.051));
            }
          }
        }
      }
      // Raised walk boards with visible joints on the south elevation.
      if(south) {
        for(let i=0;i<5;i++) {
          const outer=reach-.164*i;
          face(i%2?oak:'#a97a55',at(-half,level+.008,outer),at(half,level+.008,outer),
            at(half,level+.008,outer-.157),at(-half,level+.008,outer-.157));
          panel(-half,half,outer,level,level+.008,beam);
        }
      }
      // Return the flared eave to the beam. With the turned hips
      // the roof itself rises above the head of the screen.
      const inner=u=>at(u*(width+.04),eave-.215,wall+.04);
      const outer=u=>at(u*(across?d0:w),eave-.175+lift*u**4,across?w:d0);
      for(let i=-n;i<n;i++) {
        const a=i/n,b=(i+1)/n;
        face(dark,inner(a),inner(b),outer(b),outer(a));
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
        if(stair&&abs((l+r)*.5)<1.1) {
          // Paired leaves and pale sidelights in the east-front view.
          // Keep all framing inside the landing's .132 m wall setback.
          const k=i<bays/2?-1:1;
          const leaf=1.06, outside=Math.max(abs(l),abs(r));
          const center=k*(leaf+outside)/2, sash=leaf*.5*k;
          panel(l,r,wall+.016,level,head,paper);
          post(sash,wall+.044,leaf*.5,.018,level+.058,1.66,cedar,oak);
          post(sash,wall+.041,leaf*.5,.015,1.68,head-.095,deep);
          for(const x of [k*.034,k*leaf]) post(x,wall+.075,.033,.042,level,head,beam,cedar);
          for(const y of [level+.043,1.65,head-.062]) post((l+r)/2,wall+.07,step*.5,.045,y-.043,y+.043,beam,oak);
          post(sash,wall+.069,.023,.027,1.68,head-.095,oak);
          for(let j=1;j<=3;j++) post(sash,wall+.068,leaf*.5-.03,.024,1.68+.49*j,1.71+.49*j,cedar);
          post(k*.132,wall+.093,.043,.027,1.873,1.98,cap,trim);
          if(!light) for(let j=1;j<16;j++) {
            const y=level+(head-level)*j/16;
            panel(center-.224,center+.224,wall+.042,y-.014,y+.014,beam);
          }
          continue;
        }
        if(stair) {
          // On either side of the doors the bright, closely divided
          // shutters alternate with darker half-bays (Arnold, plate 55).
          const mid=(l+r)/2;
          const [a,b]=i%2?[l,mid]:[mid,r];
          const rows=light?13:26;
          panel(a,b,wall+.035,level+.115,head,paper);
          for(let j=1;j<rows;j++) {
            const h=level+.115+(head-level-.115)*j/rows;
            panel(a,b,wall+.059,h-.016,h+.016,beam);
          }
          post(mid,wall+.065,.033,.061,level,head,beam,oak);
          for(const y of [level+.08,head-.022]) post(mid,wall+.058,(r-l)*.5,.054,y-.045,y+.045,cedar,oak);
          continue;
        }
        const blank=index===0&&across&&side<0;
        const lattice=!blank&&(across||i===0||i===bays-1||(end&&(i===1||i===4)));
        panel(l,r,wall+.024,level+.1,head,lattice&&!south?screen:paper);
        panel(l,r,wall+.036,level+.04,level+.121,cedar);
        if(end&&across&&side>0) {
          // Plate 55 resolves many close horizontal lights on the east
          // return, in contrast to the six-bay south wall's dense grid.
          const mid=(l+r)/2;
          const rows=light?14:28;
          panel(l,r,wall+.046,level+.12,head,paper);
          if(index===3) for(let j=1;j<rows;j++) {
            const y=level+.12+(head-level-.12)*j/rows;
            panel(l,r,wall+.061,y-.018,y+.018,beam);
          }
          post(mid,wall+.075,.031,.032,level+.12,head,beam);
          if(index===0) for(const k of [-1,1]) {
            post(mid+k*.117,wall+.072,.047,.029,1.91,2.055,edge,cap);
          }
        } else if(lattice && south) {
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
