// SPDX-License-Identifier: GPL-3.0-or-later
// Official Views 55, the three seats and low barrier on the southeast
// approach. Keep the locations and outlines in north-details, ref. 19.
export function islandFurniture(kind,e,n) {
  return (kind==='bench'||kind==='rope') && e>4501 && e<4506 && n>-11203 && n<-11186;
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
