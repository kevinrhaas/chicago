// SPDX-License-Identifier: GPL-3.0-or-later
// Official Views 55, the seats, chain, lamps, poles and strings of cup lamps round
// Ho-o-den's south walk, and the chain of Official Views 56 on the island's east loop.
// Keep the locations and outlines in north-details, refs. 19 and 24.
export function islandFurniture(kind,e,n,h) {
  if(kind==='rope' && e>4547 && e<4558 && n>-11374 && n<-11334) return 'rope';
  if(!(e>4452 && e<4516 && n>-11249 && n<-11135)) return null;
  if(kind==='rope') return h>5?'mast':h>2?'string':'rope';
  if(kind==='kiosk') return 'tent';
  return kind==='bench'||kind==='globe' ? kind : null;
}

export function drawIslandFurniture(kind,light,{box,taper,quad}) {
  const iron='#303330';
  if(kind==='rope') {
    // A single hanging line between dark posts, with light visible below.
    // The four-metre runs are scaled to unit width and 85 mm depth.
    for(const x of [-.49,0,.49]) {
      taper(x,0,0,1,.009,.43,.85,iron,light?5:8);
      if(!light) taper(x,0,.93,.07,.01,.49,1,iron,8);
    }
    const steps=light?6:12;
    for(const x of [-.49,0]) {
      const point=(t,d,y)=>[x+t*.49,.87-.89*t*(1-t)+y,d];
      for(let i=0;i<steps;i++) {
        const a=i/steps,b=(i+1)/steps;
        quad(point(a,0,-.016),point(b,0,-.016),point(b,0,.016),point(a,0,.016),iron);
        quad(point(a,-.12,0),point(b,-.12,0),point(b,.12,0),point(a,.12,0),iron);
      }
    }
    return;
  }
  if(kind==='mast') {
    // A bare pole, drawn one unit high and 160 mm square.
    taper(0,0,0,.5,.5,.5,.8,'#4a4238',light?5:9);
    taper(0,0,.5,.5,.4,.4,.62,'#4a4238',light?5:9);
    return;
  }
  if(kind==='string') {
    // Two pale poles with crossed lines between them and a small glass cup every half
    // metre, in several colours (an estimate; the plate is
    // monochrome). Scaled to the run.
    for(const x of [-.5,.5]) taper(x,0,0,1,.0075,.32,.9,'#c9bfa8',light?4:6);
    const cups=['#c9563f','#e2b04a','#4f8a62','#4a6f9c','#e8dfc8'];
    for(const [a,b,sag] of [[.97,.97,.2],[.97,.42,.06],[.42,.97,.06]]) {
      const at=t=>[t-.5,a+(b-a)*t-4*sag*t*(1-t)];
      const steps=light?4:9;
      for(let i=0;i<steps;i++) {
        const [x,y]=at(i/steps),[X,Y]=at((i+1)/steps);
        quad([x,y-.003,0],[X,Y-.003,0],[X,Y+.003,0],[x,y+.003,0],iron);
        if(!i) continue;
        taper(x,0,y-.055,.045,.0062,.24,1.25,cups[(i+Math.round(sag*50))%5],light?4:6);
      }
    }
    return;
  }
  if(kind==='tent') {
    // The pale peaked tents of plates 54 and 55: a square roof that sweeps up to a short pole,
    // a deep valance with a cut edge, four posts, a rail and a counter in the shade.
    const cloth='#f1ebda', low='#d9d2bf', shade='#4b4136', rows=[[.555,.5],[.66,.36],[.79,.205],[.9,.085],[.955,.03]];
    const side=(i,y,r,t)=>{ const c=[[-1,1],[1,1],[1,-1],[-1,-1]],a=c[i],b=c[(i+1)%4]; return [r*(a[0]+(b[0]-a[0])*t),y,r*(a[1]+(b[1]-a[1])*t)]; };
    for(let i=0;i<4;i++) {
      for(let j=1;j<rows.length;j++) {
        const [y,r]=rows[j-1],[Y,R]=rows[j];
        quad(side(i,y,r,0),side(i,y,r,1),side(i,Y,R,1),side(i,Y,R,0),cloth);
        quad(side(i,Y-.006,R,0),side(i,Y-.006,R,1),side(i,y-.006,r,1),side(i,y-.006,r,0),low);
      }
      const n=light?1:12;
      for(let k=0;k<n;k++) {
        const a=k/n,b=(k+1)/n,m=(a+b)/2,y=light?.465:.478;
        quad(side(i,y,.503,a),side(i,y,.503,b),side(i,.556,.5,b),side(i,.556,.5,a),cloth);
        quad(side(i,.556,.494,a),side(i,.556,.494,b),side(i,y,.497,b),side(i,y,.497,a),low);
        if(!light) { const d=.452; quad(side(i,d,.503,m),side(i,y,.503,b),side(i,y,.503,m),side(i,y,.503,a),cloth); quad(side(i,d,.497,m),side(i,y,.497,a),side(i,y,.497,m),side(i,y,.497,b),low); }
      }
      const [x,,z]=side(i,0,.45,0); taper(x,z,0,.57,.011,.011,1,'#8b7a5e',light?4:7);
    }
    taper(0,0,.94,.06,.009,.009,.5,'#8b7a5e',light?4:7);
    for(const z of [-.45,.45]) box(0,.2,z,.9,.014,.014,'#8b7a5e');
    for(const z of [-.45,.45]) box(0,.1,z,.9,.012,.012,'#8b7a5e');
    box(-.45,.2,0,.014,.014,.9,'#8b7a5e');
    box(-.16,0,0,.16,.2,.6,shade); box(-.16,.2,0,.19,.014,.64,'#a08a66');
    return;
  }
  if(kind==='globe') {
    // The ornate lamp at the left of plate 55: an eight-sided plinth, a fluted
    // foot, a collared shaft and a pointed glass in a pierced crown.
    const n=light?6:12, paint='#8d8878', dim='#6f6b5e';
    const turn=(rows,tone,k=n)=>{ for(let i=1;i<rows.length;i++) {
      const [y,r]=rows[i-1],[Y,R]=rows[i]; taper(0,0,y,Y-y,r,r,R/r,tone,k); } };
    turn([[0,.1],[.022,.1],[.03,.078],[.045,.074]],dim,8);
    turn([[.045,.05],[.1,.046],[.2,.034],[.215,.042],[.235,.042],[.25,.03]],paint);
    if(!light) for(let j=0;j<10;j++) { const a=j*Math.PI/5; taper(.046*Math.cos(a),.046*Math.sin(a),.05,.145,.006,.006,.7,dim,4,-.012*Math.cos(a),-.012*Math.sin(a)); }
    turn([[.25,.024],[.68,.018],[.69,.03],[.705,.03],[.72,.019],[.765,.019],[.775,.036],[.79,.034],[.8,.017],[.835,.017],[.85,.04],[.865,.046]],paint);
    if(!light) for(let j=0;j<8;j++) { const a=j*Math.PI/4; taper(.043*Math.cos(a),.043*Math.sin(a),.86,.03,.005,.005,.4,dim,4,.006*Math.cos(a),.006*Math.sin(a)); }
    turn([[.865,.028],[.885,.04],[.91,.043],[.94,.036],[.965,.018],[.975,.011]],'#f0ead6');
    turn([[.975,.013],[.985,.009],[1,.002]],dim);
    return;
  }
  // Broad back boards with daylight between them, narrower seat slats,
  // three open iron frames. The cast scrolls are a reading of the shadows.
  for(let i=0;i<5;i++) box(0,.431,-.201+i*.094,1.9,.041,.083,i%2?'#80614a':'#886850');
  for(let i=0;i<2;i++) box(0,.596+i*.224,.198+i*.044,1.9,.123,.035,'#805d44',1,0,.025);
  for(const x of [-.785,0,.785]) {
    box(x,.39,0,.053,.041,.48,iron);
    box(x,.408,.189,.034,.535,.029,iron,1,0,.108);
    box(x,.104,0,.021,.022,.305,iron);
    for(const s of [-1,1]) {
      // Curved, flaring foot with a narrow waist.
      const count=light?3:6;
      const leg=t=>s*(.132+.41*(t-.45)**2);
      for(let i=0;i<count;i++) {
        const a=i/count,b=(i+1)/count;
        box(x,.394*a,leg(a),.032,.394/count,.026,iron,1,0,leg(b)-leg(a));
      }
      if(light) continue;
      const curl=(t,k)=>{
        const a=4.6*t,r=.091-.046*t+k;
        return [x,.235+r*Math.sin(a),s*(.063+r*Math.cos(a))];
      };
      for(let i=0;i<10;i++) {
        const a=i/10,b=(i+1)/10;
        quad(curl(a,-.009),curl(b,-.009),curl(b,.009),curl(a,.009),iron);
      }
    }
  }
}
