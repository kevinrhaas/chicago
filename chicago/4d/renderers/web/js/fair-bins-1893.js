// SPDX-License-Identifier: GPL-3.0-or-later
/** Open service pail for dry sweepings. The collection service is documented,
 * the receptacle is inferred. See WASTE-BASKETS.md. Local ground 0, rim 1. */
export function wasteBin1893({quad,tri,light}) {
  const n=light?10:16;
  const seam='#48504e', zinc='#757b76', edge='#a6aba2', iron='#393e3c';
  const circle=(r,y)=>Array.from({length:n},(_,i)=>{
    const a=(i+.5)*2*Math.PI/n;
    return [r*Math.cos(a),y,r*Math.sin(a)];
  });
  // One continuous folded sheet, from the standing seam at the foot up
  // over the wired lip, then back down the inside to the recessed floor.
  const foot=circle(.30,0);
  let prev=foot;
  function course(r,y,color) {
    const row=circle(r,y);
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      quad(prev[i],row[i],row[j],prev[j],color);
    }
    prev=row;
  }
  course(.30,.048,seam);
  course(.287,.059,edge);
  if(!light) {
    course(.296,.19,'#646b68');
    course(.305,.20,seam);
    course(.305,.22,zinc);
    course(.299,.23,edge);
    course(.331,.70,zinc);
    course(.339,.71,seam);
    course(.339,.73,zinc);
    course(.333,.74,edge);
  }
  course(.348,.945,zinc);
  course(.365,.96,seam);
  course(.365,.988,zinc);
  course(.351,1,edge);
  course(.333,.993,'#919790');
  course(.331,.935,'#545b59');
  if(!light) course(.32,.78,'#3c4240');
  course(.27,.06,'#272a29');
  for(let i=0;i<n;i++) {
    const j=(i+1)%n;
    tri([0,.06,0],prev[j],prev[i],'#191c1c');
    tri([0,0,0],foot[i],foot[j],iron);
  }

  // Two hanging grips and their folded metal ears. Keep the opening
  // between grip and wall visible in both detail levels.
  for(const side of [-1,1]) {
    const point=(x,y,z)=>[side*x,y,side*z];
    const path=light
      ? [[-.10,.86],[-.10,.74],[.10,.74],[.10,.86]]
      : [[-.10,.86],[-.10,.78],[-.076,.746],[.076,.746],[.10,.78],[.10,.86]];
    let last;
    for(let i=0;i<path.length;i++) {
      const [z,y]=path[i];
      const [az,ay]=path[Math.max(0,i-1)], [bz,by]=path[Math.min(path.length-1,i+1)];
      const scale=.013/Math.hypot(by-ay,bz-az);
      const dy=(bz-az)*scale, dz=(ay-by)*scale;
      const loop=[point(.362,y-dy,z-dz),point(.386,y-dy,z-dz),
                  point(.386,y+dy,z+dz),point(.362,y+dy,z+dz)];
      if(last) for(let k=0;k<4;k++) {
        const j=(k+1)%4;
        quad(last[k],last[j],loop[j],loop[k],k===2?zinc:iron);
      }
      last=loop;
    }
    for(const z of [-.10,.10]) {
      const tab=(x0,x1)=>[point(x0,.834,z-.026),point(x0,.886,z-.026),
                    point(x1,.886,z+.026),point(x1,.834,z+.026)];
      const near=light?.320:.323, far=.307;
      const back=z<0?tab(far,near):tab(near,far), front=tab(.388,.388);
      if(light) quad(...front,seam);
      for(let i=0;i<4;i++) {
        const j=(i+1)%4;
        quad(back[i],back[j],front[j],front[i],i===1?edge:seam);
      }
      if(!light) for(let i=0;i<4;i++) {
        tri(front[i],front[(i+1)%4],point(.399,.86,z),zinc);
      }
    }
  }
}
