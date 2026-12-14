// SPDX-License-Identifier: GPL-3.0-or-later
// Stock Pavilion. Field Museum Library GN90799d_CON_095w records the
// elevation. The inset ring on Union News and Kilburn's stereo 8391
// inform the roof over the stands, open toward the exhibition yard.
export function drawStock(record, datum, bottom, { light, strip, vertex, slab }) {
  const outline = record.parts[0].pts;
  const center = outline.reduce(([x,z],[u,v]) => [x+u/outline.length,z+v/outline.length], [0,0]);
  const mix = (a,b,t) => [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  const next = i => outline[(i+1)%outline.length];
  const inner = (p,d) => mix(p,center,d);
  const chalk='#f3e7ca', stucco='#e3d4b7', cream='#fcf2d9', shade='#b6a48c', bronze='#826b4f';
  const reveal='#897a68', wood='#695746', board='#977654', rail='#584733', glass='#3c413e', room='#272423';
  const roof='#706b5e', ground='#cbb78f', teal='#536760';
  const y = h => datum+h;
  const foot = bottom-datum;

  // Keep the original 24-sided footprint. Blend a regular bay pitch with
  // two bays per short segment and three per long one around the oval.
  const stations=[], lengths=[0];
  for(const [i,p] of outline.entries()) {
    const q=next(i), d=Math.hypot(p[0]-q[0],p[1]-q[1]);
    const count=d>14?3:2;
    for(let j=0;j<count;j++) stations.push(lengths[i]+j*d/count);
    lengths.push(lengths[i]+d);
    strip(p,q,bottom,y(.18),shade);
    strip(p,q,y(.18),y(.24),stucco,inner(q,.04),inner(p,.04));
  }
  const bays=stations.length;
  const rim=stations.map((s,i) => {
    const d=.33*s+.67*i*lengths[outline.length]/bays;
    const j=lengths.findIndex(k=>k>d)-1;
    return mix(outline[j],next(j),(d-lengths[j])/(lengths[j+1]-lengths[j]));
  });

  // Each elevation lies on a chord. The depth parameter is a fraction
  // toward the centre, so the cornice mitres meet at the ends of bays.
  const wall=.013;
  let a,b,width;
  const xy=(x,d) => inner(mix(a,b,x),d);
  function face(tint,p,q,r,s) {
    const at=([u,h,d])=>vertex(xy(u,d),y(h),tint);
    at(p); at(q); at(r);
    if(s) { at(p); at(r); at(s); }
  }
  function panel(l,r,d,lo,hi,tint,to=d) {
    strip(xy(l,d),xy(r,d),y(lo),y(hi),tint,xy(r,to),xy(l,to));
  }
  function course(d,lo,hi,tint,to=d) {
    panel(0,1,d,lo,hi,tint,to);
  }
  function jamb(x,z,t,lo,hi,tint) {
    strip(xy(x,z),xy(x,t),y(lo),y(hi),tint);
  }
  function pane(l,r,d,lo,hi) {
    const at=(u,h,i,j)=>vertex(xy(u,d),y(h),'#81918e',(1+109*i)/256,j);
    at(l,lo,0,0); at(r,lo,1,0); at(r,hi,1,1);
    at(l,lo,0,0); at(r,hi,1,1); at(l,hi,0,1);
  }

  // The dark lower storey in the print alternates single doors,
  // narrow lights and broad gates. Entrances end in a shaded recess.
  function portal(l,r,sill,gate=false) {
    const depth=gate ? .036 : (light ? wall : .02);
    if(!light||gate) {
      jamb(l,wall,depth,sill,4.38,reveal);
      jamb(r,depth,wall,sill,4.38,wood);
      panel(r,l,wall,4.38,4.38,wood,depth);
      if(sill>0) panel(r,l,depth,sill,sill,cream,wall);
    }
    if(gate) {
      panel(l,r,depth,sill,4.38,room);
      if(!light) {
        for(let j=1;j<9;j++) {
          const u=l+j*(r-l)/9;
          panel(u-.008,u+.008,depth-.003,.15,3.21,wood);
        }
        for(const h of [.22,2.85]) panel(l,r,depth-.005,h,h+.12,bronze);
      }
    } else pane(l,r,depth,sill,4.38);
  }
  function arcade(i) {
    if(i%7===1) {
      panel(0,.104,wall,foot,4.38,stucco);
      portal(.104,.896,foot,true);
      panel(.896,1,wall,foot,4.38,stucco);
    } else {
      let previous=0;
      for(let j=0;j<3;j++) {
        const u=(j+.5)/3, door=j===1&&i%3!==1;
        const l=u-(door ? .126 : .097), r=2*u-l;
        const sill=door?foot:1.62;
        panel(previous,l,wall,foot,4.38,stucco);
        if(j===2) panel(r,1,wall,foot,4.38,stucco);
        if(!door)panel(l,r,wall,foot,sill,stucco);
        portal(l,r,sill);
        previous=r;
      }
    }
    course(wall,4.38,5.32,stucco);
    course(.007,5.24,5.39,chalk);
    if(!light) {
      course(wall,5.19,5.24,shade,.007);
      course(.007,5.39,5.46,rail,wall);
    }
  }

  // A recessed, blind panel beneath each glazed round head. Model the
  // soffit and the individual bars of the upper sash in the near mesh.
  function arch() {
    const l=.112, r=1-l, start=8.41, spring=9.58, rise=2.09;
    const n=light?6:10, d=light ? wall : .022;
    panel(0,l,wall,5.32,spring,stucco);
    panel(r,1,wall,5.32,spring,stucco);
    if(!light) {
      jamb(l,wall,d,5.32,spring,reveal);
      jamb(r,d,wall,5.32,spring,shade);
      panel(l,r,wall,5.32,5.32,reveal,d);
    }
    panel(l,r,d,5.32,start,stucco);
    panel(l,r,d-.007,start-.21,start,cream);
    if(!light) {
      panel(l,r,d,start-.21,start-.21,shade,.015);
      panel(l,r,.015,start,start,cream,d);
      panel(l,r,d,start,spring,glass);
    } else pane(l,r,d,start,spring);
    const edge=(k,z)=>[.5+(r-.5)*Math.cos(k*Math.PI/n),spring+rise*Math.sin(k*Math.PI/n),z];
    for(let k=0;k<n;k++) {
      const p=edge(k,wall), q=edge(k+1,wall), u=edge(k,d), v=edge(k+1,d);
      face(stucco,q,p,[p[0],12.93,wall],[q[0],12.93,wall]);
      face(glass,[.5,spring,d],u,v);
      if(!light) face(reveal,p,q,v,u);
    }
    panel(0,l,wall,spring,12.93,stucco);
    panel(r,1,wall,spring,12.93,stucco);
    const bars=light?4:9;
    for(let k=1;k<bars;k++) {
      const u=l+(r-l)*k/bars;
      const high=spring+rise*Math.sqrt(1-(2*k/bars-1)**2);
      panel(u-.009,u+.009,d-.002,start,high,chalk);
    }
    const rows=light?2:6;
    for(let k=1;k<rows;k++) {
      const h=start+(spring+rise-start)*k/rows;
      const dx=(r-.5)*Math.sqrt(1-(Math.max(0,h-spring)/rise)**2);
      panel(.5-dx,.5+dx,d-.003,h-.035,h+.035,stucco);
    }
  }
  function parapet() {
    course(wall,12.93,14.43,stucco);
    if(!light) {
      course(.011,12.91,13.01,shade);
      course(wall,14.43,14.58,reveal,.007);
      course(.007,14.58,14.73,chalk);
    }
    course(light ? wall : .007,light ? 14.43 : 14.73,14.98,rail,0);
    course(0,14.98,15.35,chalk);
    course(0,15.35,15.49,cream,.009);
    course(.009,15.49,15.65,shade);
    // Open rail above the cornice, with a square panel below each staff.
    const post=.56/width;
    for(const [l,r] of [[0,post],[1-post,1]]) {
      panel(l,r,.006,15.49,16.82,chalk);
      if(!light) {
        panel(r,l,.032,15.49,16.86,shade);
        const u=l===0?r:l;
        jamb(u,l===0 ? .006 : .032,l===0 ? .032 : .006,15.49,16.86,shade);
        const edge=l===0 ? 0 : 1;
        const inset=(x,k)=>edge+(x-edge)*k;
        panel(inset(l,.74),inset(r,.74),.004,15.79,16.64,bronze);
        panel(inset(l,.59),inset(r,.59),.002,15.94,16.49,stucco);
      }
    }
    if(light) panel(post,1-post,.006,15.65,16.82,wood);
    else {
      const count=Math.round((width-1.12)/.39);
      for(let j=0;j<count;j++) {
        const x=post+(1-2*post)*(j+.5)/count;
        const dx=.084/width;
        face(stucco,[x-dx,15.6,.013],[x+dx,15.6,.013],[x+dx*.54,16.86,.013],[x-dx*.54,16.86,.013]);
        panel(x-dx*1.32,x+dx*1.32,.011,15.94,16.25,cream);
      }
    }
    if(!light) course(.028,16.82,16.82,shade,.006);
    course(.006,16.82,17,cream);
    course(.006,17,17,chalk,.028);
    panel(1,0,.028,16.82,17,shade);
  }
  function flags(i) {
    const n=light?3:4, high=22.79+.16*Math.sin(2.3*i);
    const pole=(j,r)=>{
      const p=xy(0,wall), t=j*2*Math.PI/n;
      return [p[0]+r*Math.cos(t),p[1]+r*Math.sin(t)];
    };
    for(let j=0;j<n;j++)strip(pole(j,.059),pole(j+1,.059),y(16.94),y(high),bronze,pole(j+1,.036),pole(j,.036));
    const length=1.72+.29*Math.sin(i*7.5);
    const cloth=(u,v,d=0)=>[u*length/width,high-.22-u*(.36+u*.66)-1.34*v,wall+d+.007*Math.sin(7*u+i*.45)*u];
    function band(x,u,l,r,color,d=0) {
      const p=cloth(x,r,d), q=cloth(u,r,d), s=cloth(u,l,d), t=cloth(x,l,d);
      face(color,p,q,s,t);
      face(color,p,t,s,q);
    }
    if(i%4===0&&!light) {
      for(let j=0;j<13;j++) {
        const tint=j%2?cream:'#9a3a30';
        band(.43,1,j/13,(j+1)/13,tint);
        if(j>=7)band(0,.43,j/13,(j+1)/13,tint);
      }
      band(0,.43,0,7/13,'#314865');
    } else if(light) band(0,1,0,1,['#92433c',teal,chalk][i%3]);
    else {
      const tint=i%3===1?teal:chalk;
      band(0,.47,0,1,tint);
      band(.47,.78,0,1,tint);
      band(.78,1,0,1,i%3===1?chalk:'#c2a075');
    }
  }
  function gallery() {
    // The roof pitches away from the yard. The stand and its front
    // barrier sit inside the existing solid pedestrian boundary.
    const front=.324, back=.052;
    course(.008,15.33,15.82,roof,.352);
    panel(1,0,.352,15.24,15.82,wood);
    course(.352,15.24,14.73,wood,.027);
    panel(1,0,.028,5.2,14.78,rail);
    panel(1,0,front,0,1.39,wood);
    if(light) {
      panel(1,0,front,1.36,7.31,board,back);
      panel(0,.027,front,1.24,15.72,shade);
      panel(.027,0,front,1.24,15.72,shade);
    } else {
      const rows=10;
      for(let k=0;k<rows;k++) {
        const d=front+(back-front)*k/rows, t=d+(back-front)/rows;
        const h=1.39+k*.588;
        panel(1,0,d,h,h,board,t);
        panel(1,0,t,h,h+.588,wood);
      }
      panel(1,0,back,1.29,7.36,rail);
      panel(1,0,back,7.36,7.36,wood,.028);
      panel(1,0,.332,1.27,1.49,cream);
      panel(1,0,.332,1.49,1.49,stucco,front);
      panel(0,.038,.318,1.24,15.72,shade);
      panel(.038,0,.326,1.24,15.72,stucco);
      jamb(.038,.318,.326,1.24,15.72,shade);
      jamb(0,.326,.318,1.24,15.72,wood);
    }
  }

  slab(rim.map(p=>inner(p,.319)),y(.07),ground);
  for(let i=0;i<bays;i++) {
    a=rim[i]; b=rim[(i+1)%bays];
    width=Math.hypot(a[0]-b[0],a[1]-b[1]);
    arcade(i);
    arch();
    parapet();
    flags(i);
    gallery();
  }
}
