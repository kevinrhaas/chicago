// The Dance Ship, April plan image 3. The outline is clockwise, starting
// at the lake end. The two dashed cross sections carry a second storey.
import { facadeFrame } from './exhibition-facades-1933.js';

const enamel='#f8efd8', shade='#28313e', blue='#244a5e', red='#ae4027';
const bronze='#b48046', glass='#46606a', timber='#ba966b';
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

export function drawDanceShip(record,datum,bottom,api) {
  const {light,strip,vertex,slab}=api, frame=facadeFrame(datum,api);
  const {pts,height_m:deck,wall,roof}=record.parts[0];
  const [a,b,c,d,e,f]=pts;
  const bow=14*.3048, upper=deck+3.15, at=y=>datum+y;
  const left=t=>mix(a,f,t), right=t=>mix(b,c,t);
  // Fractions of the straight sides measured from the stern to the bow break.
  const houses=[[.20,.34],[.91,1]];

  function rail(p,q,y) {
    const {w,panel}=frame(p,q);
    const bays=Math.ceil(w/(light ? 3.2 : 1.75));
    // Both faces are visible above the deck.
    for (const face of [panel,frame(q,p).panel]) {
      face(0,w,y+.93,y+1.03,bronze,0);
      if (!light) face(0,w,y+.46,y+.52,enamel,0);
      for (let i=0;i<=bays;i++) {
        const x=(w-.09)*i/bays;
        face(x,x+.09,y,y+.93,enamel,0);
      }
    }
  }

  function port({xy},x,y) {
    const n=light ? 8 : 14;
    function disc(r,out,tint) {
      const point=t=>vertex(xy(x+r*Math.cos(t),out),at(y+r*Math.sin(t)),tint);
      for (let i=0;i<n;i++) {
        vertex(xy(x,out),at(y),tint);
        point(2*Math.PI*i/n);
        point(2*Math.PI*(i+1)/n);
      }
    }
    disc(.49,.04,bronze);
    disc(.39,.072,shade);
    if (!light) disc(.33,.093,glass);
  }

  function windows(face,y,h,count,door=false) {
    const {w,panel,ledge}=face;
    const step=(w-.72)/count;
    for (let i=0;i<count;i++) {
      const x=.36+i*step, mid=x+step/2;
      const sill=door && i===Math.floor(count/2) ? deck : y;
      panel(x+.10,x+step-.10,sill,h,shade,.026);
      if (light) continue;
      panel(x+.19,x+step-.19,sill+.10,h-.42,glass,.044);
      panel(x+.19,x+step-.19,h-.34,h-.10,'#6e8c93',.044);
      panel(mid-.045,mid+.045,sill,h,wall,.067);
      panel(x+.09,x+step-.09,h-.42,h-.34,wall,.072);
    }
    if (door) {
      const gap=.36+Math.floor(count/2)*step;
      ledge(.24,gap,y-.13,y,blue,.18);
      ledge(gap+step,w-.24,y-.13,y,blue,.18);
    } else ledge(.24,w-.24,y-.13,y,blue,.18);
    ledge(.16,w-.16,h,h+.17,enamel,.42,bronze);
  }

  function entrance(face) {
    const {w,panel,ledge}=face, mid=w/2;
    panel(mid-1.75,mid+1.75,0,2.98,shade,.065);
    for (const dx of [-1.66,0,1.66]) {
      const x=mid+dx;
      ledge(x-.065,x+.065,0,2.98,bronze,.19);
    }
    for (const side of [-1,1]) {
      const centre=mid+side*.83, handle=mid+side*.19;
      panel(centre-.63,centre+.63,.77,2.43,glass,.09);
      if (light) continue;
      panel(centre-.63,centre+.63,2.52,2.84,'#6e8c93',.09);
      panel(centre-.63,centre+.63,.14,.61,blue,.09);
      ledge(handle-.03,handle+.03,.89,1.47,bronze,.17);
    }
    ledge(mid-2.06,mid+2.06,2.98,3.25,red,1.08,bronze);
  }

  // The north approach in Newberry 417520. Keep the Sanborn hull. The
  // curved gallery and bridge above it are estimates from that oblique view.
  function bridge() {
    const cross=frame(f,c);
    const place=(x,out)=>cross.xy(cross.w/2+x,out);
    const iron='#20232b', brass='#a38462', darkGlass='#26405a';
    const crown=upper+3.22, head=crown+2.65;
    function round(p,lo,hi,r,paint,n=light ? 5 : 8,q=p,top=r) {
      const ring=(origin,radius)=>Array.from({length:n},(_,i)=>{
        const t=i*Math.PI*2/n;
        return [origin[0]+radius*Math.cos(t),origin[1]+radius*Math.sin(t)];
      });
      const base=ring(p,r),cap=ring(q,top);
      base.forEach((point,i)=>{
        const j=(i+1)%n;
        strip(point,base[j],at(lo),at(hi),paint,cap[j],cap[i]);
      });
      return cap;
    }
    // The overhang narrows to a triangle at each end of the gallery.
    function quad([p,y],[q,z],[s,h],[t,k],paint) {
      if (q!==s || z!==h) {
        vertex(p,at(y),paint); vertex(q,at(z),paint); vertex(s,at(h),paint);
      }
      if (p!==t || y!==k) {
        vertex(p,at(y),paint); vertex(s,at(h),paint); vertex(t,at(k),paint);
      }
    }

    function pendant(p,ceiling) {
      const tint='#faedcf';
      round(p,ceiling-.81,ceiling-.17,.033,brass,5);
      const bulb=round(p,ceiling-.92,ceiling-.83,.122,tint,8);
      api.peak(bulb.reverse(),at(ceiling-.92),p,at(ceiling-1),tint);
      round(p,ceiling-.83,ceiling-.79,.122,tint,8,p,.028);
    }

    // The gallery steps down toward the lower bow. Keep a solid return at
    // either end of the run of tall, alternating panels seen behind the posts.
    // Coordinates are metres across the ship and forward of the bow break.
    const edge=[[-7.62,3.09],[-5.75,4.76],[-3.79,6.16],[-2.05,6.98],
      [-.15,7.49],[2.15,7.89],[4.25,6.22],[6.4,4.12],[8.4,1.98]];
    const rim=[f,...edge.map(([x,y])=>place(x,y)),c];
    const inset=[f,...edge.map(([x,y],i)=>place(x*.91,y*(i===0 ? .91 : .79))),c];
    // The eave falls about 90 cm from the side to the foremost post.
    const foremost=Math.max(...edge.map(([,y])=>y));
    const level=[upper,...edge.map(([,y])=>upper-.90*Math.max(0,y-3)/(foremost-3)),upper];
    const railHeight=.59,setback=.22;
    const guard=rim.map((p,i)=>mix(p,inset[i],setback));
    const high=level.map(y=>y+(upper-y)*setback);

    function handrail(i) {
      const g=guard[i-1],h=guard[i],y=high[i-1],z=high[i];
      const {w,xy}=frame(g,h);
      const side=light ? 0 : .042;
      const u=xy(0,side),v=xy(w,side),a=xy(0,-side),b=xy(w,-side);
      const r=y+railHeight,s=z+railHeight;
      quad([u,r-.093],[v,s-.093],[v,s],[u,r],iron);
      quad([b,s-.093],[a,r-.093],[a,r],[b,s],iron);
      round(h,z-.08,s,.073,iron,4);
      if (!light) {
        quad([u,r],[v,s],[b,s],[a,r],iron);
        quad([v,s-.093],[u,r-.093],[a,r-.093],[b,s-.093],iron);
        round(mix(g,h,.5),(y+z)*.5-.08,(r+s)*.5,.06,iron,4);
      }
    }

    slab(inset,at(upper),roof);
    round(f,upper,upper+railHeight,.073,iron,4);
    for (let i=1;i<rim.length;i++) {
      const p=rim[i-1],q=rim[i],lo=level[i-1],hi=level[i];
      const a=inset[i-1],b=inset[i];
      if (i===1 || i===rim.length-1) {
        strip(a,b,at(bow),at(upper),wall);
      } else {
        const {w,panel,ledge}=frame(a,b);
        strip(a,b,at(bow),at(bow+2.52),wall);
        strip(a,b,at(bow+2.52),at(upper),'#929388');
        for (let j=0;j<2;j++) {
          const mid=(j+.5)*w/2,half=w*.148;
          const door=i===3 && j===1;
          const sill=bow+(door ? 0 : .46),lintel=bow+(j ? 2.31 : 2.09);
          panel(mid-half,mid+half,sill,lintel,shade,.03);
          if (door || light) continue;
          panel(mid-half+.067,mid+half-.067,sill+.069,lintel-.15,'#bfc6ba',.052);
          ledge(mid-half-.02,mid+half+.02,sill-.056,sill,shade,.113,brass);
          ledge(mid-half-.04,mid+half+.04,lintel,lintel+.055,blue,.108);
        }
        if (!light) pendant(mix(mix(p,q,.5),mix(a,b,.5),.32),(lo+hi)*.5);
      }
      // A short return behind the last post closes the dark end of the view.
      if (i===6) {
        quad([b,bow],[q,bow],[q,hi-.31],[b,upper-.31],shade);
        quad([q,bow],[b,bow],[b,upper-.31],[q,hi-.31],shade);
      }
      quad([p,lo],[q,hi],[b,upper],[a,upper],roof);
      quad([q,hi-.31],[p,lo-.31],[a,upper-.31],[b,upper-.31],shade);
      quad([p,lo-.31],[q,hi-.31],[q,hi],[p,lo],enamel);
      if (i<rim.length-1) {
        round(q,bow,hi-.29,.072,enamel);
        if (!light) {
          round(q,bow,bow+.16,.097,brass);
          round(q,hi-.43,hi-.29,.076,wall,8,q,.13);
        }
      }
      handrail(i);
    }

    // Wrap the dark bridge glazing around the rounded corners. The cap
    // projects over the heads of the windows, with a dark underside.
    const front=[[-6.95,-3.27],[-6.95,2.79],[-5.38,3.62],[-4.09,4.22],
      [-2.8,4.56],[-1.5,4.89],[0,5.24],[1.5,4.89],[2.8,4.56],
      [4.09,4.22],[5.38,3.62],[6.95,2.79],[6.95,-3.27]];
    const eaves=front.map(([x,y])=>place(x,y));
    const cabin=front.map(([x,y])=>place(x*.94,y*.905));
    cabin.forEach((p,i)=>{
      const j=(i+1)%cabin.length,q=cabin[j],a=eaves[i],b=eaves[j];
      const {w,panel,ledge}=frame(p,q);
      strip(p,q,at(upper),at(crown-.37),wall);
      const count=(i===5 || i===6) ? 0 : Math.max(1,Math.round(w/1.58));
      for (let k=0;k<count;k++) {
        const start=w*k/count,end=w*(k+1)/count;
        panel(start+.073,end-.073,upper+.64,crown-1,light ? darkGlass : iron,.022);
        if (!light) {
          panel(start+.124,end-.124,upper+.69,crown-1.05,darkGlass,.039);
          ledge(start,start+.073,upper+.55,crown-.96,enamel,.092);
        }
      }
      if (!light) ledge(0,w,upper+.55,upper+.64,brass,.12);
      quad([p,crown-.37],[q,crown-.37],[b,crown-.37],[a,crown-.37],shade);
      strip(a,b,at(crown-.37),at(crown-.29),iron);
      strip(a,b,at(crown-.29),at(crown),enamel);
    });
    slab(eaves,at(crown),roof);

    // The two dark uprights line up along the centre of the ship. The
    // cross brace, top tie and drop are visible against the sky.
    const aft=place(0,1.68),fore=place(0,4.91),mid=mix(aft,fore,.5);
    for (const post of [aft,fore]) {
      const cap=round(post,post===fore ? upper : crown,head,.265,iron,light ? 8 : 14);
      slab(cap,at(head),iron);
      if (!light) {
        round(post,head-.13,head-.08,.277,shade,14);
        round(post,head-.62,head-.44,.28,shade,14);
      }
    }
    const tie=frame(aft,fore);
    tie.ledge(0,tie.w,head-.55,head-.47,iron,.065);
    for (const [start,end] of [[aft,fore],[fore,aft]])
      round(start,crown+.06,head-.52,.057,iron,6,end);
    round(mid,head-1.55,head-.52,.047,iron);
    round(mid,head-1.68,head-1.41,.142,iron);
    if (!light) round(mid,head-.75,head-.53,.098,brass);
  }

  // Split the deck along the step down to the 14-foot bow. Keep the
  // six traced vertices, including the two unequal facets at the nose.
  // Run the boards along the long axis of the exposed dance floor.
  const boards=light ? 1 : 68;
  for (let i=0;i<boards;i++) {
    const t=i/boards, u=(i+1)/boards;
    slab([mix(a,b,t),mix(f,c,t),mix(f,c,u),mix(a,b,u)],at(deck),i%2 ? '#b59065' : timber);
  }
  slab([f,e,d,c],at(bow),timber);
  strip(f,c,at(bow),at(deck),wall);
  for (const [p,q,h] of [[a,f,deck],[c,b,deck],[b,a,deck],[f,e,bow],[e,d,bow],[d,c,bow]]) {
    const face=frame(p,q), {w,ledge}=face;
    strip(p,q,bottom,at(.68),blue);
    strip(p,q,at(.68),at(.83),red);
    strip(p,q,at(.83),at(h-.52),wall);
    strip(p,q,at(h-.52),at(h-.22),blue);
    strip(p,q,at(h-.22),at(h),enamel);
    ledge(0,w,h-.22,h,enamel,.21);
    if (h===deck) {
      windows(face,1.21,3.73,Math.round(w/3.1));
    } else {
      if (p===e) {
        for (const t of [.24,.5,.76]) port(face,t*w,2.15);
      } else {
        entrance(face);
        for (const t of [.16,.84]) port(face,t*w,2.15);
      }
      ledge(0,w,h,h+.19,enamel,.08,bronze);
    }
  }

  rail(b,a,deck);
  for (const [lo,hi] of [[0,houses[0][0]],[houses[0][1],houses[1][0]]]) {
    rail(left(lo),left(hi),deck);
    rail(right(hi),right(lo),deck);
  }
  for (const [lo,hi] of houses) {
    const ring=[left(lo),left(hi),right(hi),right(lo)];
    ring.forEach((p,i)=>{
      if (hi===1 && i===1) return; // The gallery replaces this straight front.
      const q=ring[(i+1)%4], face=frame(p,q), {w,ledge}=face;
      strip(p,q,at(deck),at(upper-.39),wall);
      strip(p,q,at(upper-.39),at(upper-.19),red);
      strip(p,q,at(upper-.19),at(upper),enamel);
      const door=(lo===houses[0][0] && i===1) || (lo===houses[1][0] && i===3);
      windows(face,deck+.81,upper-.66,door ? 9 : Math.round(w/2.1),door);
      ledge(0,w,upper-.19,upper,enamel,.25);
    });
    slab(ring,at(upper),roof);
  }
  bridge();
}
